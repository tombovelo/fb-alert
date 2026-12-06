import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { SubscriptionStatus, User } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import {
  effectiveSubscriptionStatus,
  isSubscriptionLapsed,
  subscriptionEndsAt,
  type SubscriptionUser,
} from '../common/subscription';
import {
  AdminSubscriptionDto,
  PaymentPhoneDto,
  PushTokenDto,
  SubmitRequestDto,
} from './dto/user.dto';

/** Limite de surveillances (actives ou en pause) par statut d'abonnement. */
export const MONITOR_LIMITS: Record<SubscriptionStatus, number> = {
  TRIAL: 1,
  ACTIVE: Infinity,
  EXPIRED: 0,
  CANCELLED: 0,
};

@Injectable()
export class UserService {
  private readonly logger = new Logger(UserService.name);

  constructor(private readonly prisma: PrismaService) {}

  async profile(user: User) {
    await this.expireUserIfLapsed(user);
    return this.prisma.user.findUniqueOrThrow({
      where: { id: user.id },
      select: {
        id: true,
        email: true,
        role: true,
        subscriptionStatus: true,
        subscriptionExpiresAt: true,
        pushToken: true,
        aiEnabled: true,
        createdAt: true,
        _count: { select: { monitors: true, notifications: true } },
      },
    });
  }

  setAiEnabled(user: User, enabled: boolean) {
    return this.prisma.user.update({
      where: { id: user.id },
      data: { aiEnabled: enabled },
      select: { id: true, aiEnabled: true },
    });
  }

  savePushToken(user: User, dto: PushTokenDto) {
    return this.prisma.user.update({
      where: { id: user.id },
      data: { pushToken: dto.token },
      select: { id: true, pushToken: true },
    });
  }

  /**
   * Liste des abonnements (utilisateurs non-admin) pour le menu admin.
   * Bascule automatiquement en EXPIRED un abonnement ACTIVE dont la date
   * de fin est passée.
   */
  async adminSubscriptions() {
    await this.expireLapsedSubscriptions();

    const users = await this.prisma.user.findMany({
      select: {
        id: true,
        email: true,
        role: true,
        subscriptionStatus: true,
        subscriptionExpiresAt: true,
        subscriptionMonths: true,
        aiEnabled: true,
        createdAt: true,
        _count: { select: { monitors: true } },
        subscriptionRequest: {
          select: {
            id: true,
            months: true,
            paymentReference: true,
            senderPhone: true,
            createdAt: true,
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    return users.map((row) => ({
      id: row.id,
      email: row.email,
      role: row.role,
      subscriptionStatus: row.subscriptionStatus,
      subscriptionExpiresAt: row.subscriptionExpiresAt,
      subscriptionMonths: row.subscriptionMonths,
      aiEnabled: row.aiEnabled,
      monitorCount: row._count.monitors,
      createdAt: row.createdAt,
      pendingRequest: row.subscriptionRequest,
    }));
  }

  /**
   * Modifie l'abonnement d'un utilisateur.
   * - status ACTIVE + durationMonths (champ libre, en mois) → expiration =
   *   maintenant + N mois.
   * - status ACTIVE sans durée → sans expiration (illimité jusqu'à action).
   * - TRIAL / EXPIRED / CANCELLED → expiration vidée.
   */
  async adminUpdateSubscription(id: string, dto: AdminSubscriptionDto) {
    const user = await this.prisma.user.findUnique({ where: { id } });
    if (!user) {
      throw new NotFoundException('Utilisateur introuvable.');
    }

    const status = dto.subscriptionStatus as SubscriptionStatus;
    let expiresAt: Date | null = null;
    let months: number | null = null;
    if (status === 'ACTIVE' && dto.durationMonths != null) {
      if (dto.durationMonths < 1 || dto.durationMonths > 60) {
        throw new BadRequestException('La durée doit être entre 1 et 60 mois.');
      }
      months = dto.durationMonths;
      expiresAt = new Date();
      expiresAt.setMonth(expiresAt.getMonth() + dto.durationMonths);
    } else if (status === 'EXPIRED' || status === 'CANCELLED') {
      expiresAt = new Date();
    }

    const updated = await this.prisma.user.update({
      where: { id },
      data: {
        subscriptionStatus: status,
        subscriptionExpiresAt: expiresAt,
        subscriptionMonths: months,
      },
      select: {
        id: true,
        email: true,
        subscriptionStatus: true,
        subscriptionExpiresAt: true,
        subscriptionMonths: true,
      },
    });

    if (user.role !== 'ADMIN') {
      if (status === 'EXPIRED' || status === 'CANCELLED') {
        await this.pauseAllMonitors(id);
      } else if (status === 'ACTIVE') {
        await this.prisma.userMonitor.updateMany({
          where: { userId: id },
          data: { isActive: true },
        });
      }
    }

    // Acceptation : la demande en attente est consommée.
    if (status === 'ACTIVE') {
      await this.prisma.subscriptionRequest.deleteMany({ where: { userId: id } });
    }
    return updated;
  }

  private async pauseAllMonitors(userId: string) {
    await this.prisma.userMonitor.updateMany({
      where: { userId, isActive: true },
      data: { isActive: false },
    });
  }

  private async expireUserIfLapsed(user: SubscriptionUser & { id: string }) {
    if (user.role === 'ADMIN') return;
    if (user.subscriptionStatus !== 'TRIAL' && user.subscriptionStatus !== 'ACTIVE') {
      return;
    }
    if (!isSubscriptionLapsed(user)) return;

    const expiresAt = subscriptionEndsAt(user) ?? new Date();
    await this.prisma.user.update({
      where: { id: user.id },
      data: { subscriptionStatus: 'EXPIRED', subscriptionExpiresAt: expiresAt },
    });
    await this.pauseAllMonitors(user.id);
  }

  /** Numéro de téléphone de paiement (paramètre global). */
  async getPaymentPhone() {
    const row = await this.prisma.appSetting.findUnique({
      where: { key: 'paymentPhone' },
    });
    return { phone: row?.value ?? null };
  }

  async setPaymentPhone(dto: PaymentPhoneDto) {
    const phone = dto.phone.trim();
    await this.prisma.appSetting.upsert({
      where: { key: 'paymentPhone' },
      create: { key: 'paymentPhone', value: phone },
      update: { value: phone },
    });
    return { phone };
  }

  /** Envoi de la demande d'abonnement (une seule à la fois). */
  async submitSubscriptionRequest(user: User, dto: SubmitRequestDto) {
    const existing = await this.prisma.subscriptionRequest.findUnique({
      where: { userId: user.id },
    });
    if (existing) {
      throw new ConflictException(
        'Une demande est déjà en attente. Veuillez attendre sa validation.',
      );
    }
    // Abonnement actif non expiré : pas de nouvelle demande possible.
    if (
      user.subscriptionStatus === 'ACTIVE' &&
      (!user.subscriptionExpiresAt || user.subscriptionExpiresAt > new Date())
    ) {
      throw new ConflictException(
        'Vous avez déjà un abonnement actif. Veuillez attendre sa fin.',
      );
    }
    const request = await this.prisma.subscriptionRequest.create({
      data: {
        months: dto.months,
        paymentReference: dto.paymentReference.trim(),
        senderPhone: dto.senderPhone.trim(),
        userId: user.id,
      },
    });
    return {
      id: request.id,
      months: request.months,
      paymentReference: request.paymentReference,
      senderPhone: request.senderPhone,
      createdAt: request.createdAt,
    };
  }

  /** Demande en attente de l'utilisateur connecté (ou null). */
  async mySubscriptionRequest(user: User) {
    const request = await this.prisma.subscriptionRequest.findUnique({
      where: { userId: user.id },
      select: {
        id: true,
        months: true,
        paymentReference: true,
        senderPhone: true,
        createdAt: true,
      },
    });
    return { request };
  }

  /** Rejet (suppression) d'une demande en attente. */
  async rejectSubscriptionRequest(id: string) {
    const request = await this.prisma.subscriptionRequest.findUnique({
      where: { id },
    });
    if (!request) throw new NotFoundException('Demande introuvable.');
    await this.prisma.subscriptionRequest.delete({ where: { id } });
    return { rejected: true, id };
  }

  async adminDeleteUser(id: string, requesterId: string) {
    if (id === requesterId) {
      throw new BadRequestException(
        'Impossible de supprimer votre propre compte.',
      );
    }

    const user = await this.prisma.user.findUnique({
      where: { id },
      select: {
        id: true,
        monitors: { select: { sourceId: true } },
      },
    });
    if (!user) throw new NotFoundException('Utilisateur introuvable.');

    const sourceIds = [...new Set(user.monitors.map((monitor) => monitor.sourceId))];
    await this.prisma.user.delete({ where: { id } });

    for (const sourceId of sourceIds) {
      const remaining = await this.prisma.userMonitor.count({
        where: { sourceId },
      });
      if (remaining === 0) {
        await this.prisma.source
          .delete({ where: { id: sourceId } })
          .catch(() => undefined);
      }
    }

    return { deleted: true, id };
  }

  /** Bascule un utilisateur en ADMIN ou USER. */
  async adminUpdateRole(id: string, role: 'ADMIN' | 'USER') {
    const user = await this.prisma.user.findUnique({ where: { id } });
    if (!user) {
      throw new NotFoundException('Utilisateur introuvable.');
    }

    const wasAdmin = user.role === 'ADMIN';
    const updated = await this.prisma.user.update({
      where: { id },
      data: { role },
      select: { id: true, email: true, role: true },
    });

    if (wasAdmin && role === 'USER') {
      const asUser = { ...user, role } as User;
      const status = effectiveSubscriptionStatus(asUser);
      if (status === 'EXPIRED' && asUser.subscriptionStatus !== 'EXPIRED') {
        await this.expireUserIfLapsed(asUser);
      } else if (status === 'EXPIRED' || status === 'CANCELLED') {
        await this.pauseAllMonitors(id);
      }
    } else if (!wasAdmin && role === 'ADMIN') {
      await this.prisma.userMonitor.updateMany({
        where: { userId: id },
        data: { isActive: true },
      });
    }

    return updated;
  }

  /** Bascule en EXPIRED les essais et abonnements ACTIVE arrivés à échéance. */
  async expireLapsedSubscriptions() {
    const candidates = await this.prisma.user.findMany({
      where: {
        role: { not: 'ADMIN' },
        subscriptionStatus: { in: ['TRIAL', 'ACTIVE'] },
      },
      select: {
        id: true,
        role: true,
        subscriptionStatus: true,
        subscriptionExpiresAt: true,
        createdAt: true,
      },
    });
    const lapsed = candidates.filter((user) => isSubscriptionLapsed(user));
    for (const user of lapsed) {
      await this.expireUserIfLapsed(user);
    }
    return lapsed.length;
  }

  /**
   * Contrôle automatique horaire : un essai ou abonnement ACTIVE arrivé à
   * échéance passe en EXPIRED sans attendre la visite de l'admin sur la page
   * Abonnements. Même règle que adminSubscriptions().
   */
  @Cron(CronExpression.EVERY_HOUR)
  async expireLapsedSubscriptionsCron() {
    try {
      const count = await this.expireLapsedSubscriptions();
      if (count > 0) {
        this.logger.log(`Abonnements expirés automatiquement : ${count}`);
      }
    } catch (err) {
      this.logger.error(`Échec de l'expiration automatique : ${String(err)}`);
    }
  }
}

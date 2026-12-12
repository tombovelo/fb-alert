import { SubscriptionStatus, User } from '@prisma/client';

export const TRIAL_DAYS = 2;
export const DAY_MS = 86_400_000;

export type SubscriptionUser = Pick<
  User,
  'role' | 'subscriptionStatus' | 'subscriptionExpiresAt' | 'createdAt'
>;

export function trialEndsAt(user: Pick<User, 'createdAt'>): Date {
  return new Date(user.createdAt.getTime() + TRIAL_DAYS * DAY_MS);
}

export function subscriptionEndsAt(user: SubscriptionUser): Date | null {
  if (user.subscriptionStatus === 'TRIAL') return trialEndsAt(user);
  return user.subscriptionExpiresAt;
}

export function effectiveSubscriptionStatus(
  user: SubscriptionUser,
  now = new Date(),
): SubscriptionStatus {
  if (user.role === 'ADMIN') return user.subscriptionStatus;
  if (
    user.subscriptionStatus === 'TRIAL' &&
    trialEndsAt(user).getTime() <= now.getTime()
  ) {
    return 'EXPIRED';
  }
  if (
    user.subscriptionStatus === 'ACTIVE' &&
    user.subscriptionExpiresAt &&
    user.subscriptionExpiresAt.getTime() <= now.getTime()
  ) {
    return 'EXPIRED';
  }
  return user.subscriptionStatus;
}

export function isSubscriptionLapsed(
  user: SubscriptionUser,
  now = new Date(),
): boolean {
  if (user.role === 'ADMIN') return false;
  const status = effectiveSubscriptionStatus(user, now);
  return status === 'EXPIRED' || status === 'CANCELLED';
}

export function subscriptionCutoff(
  user: SubscriptionUser,
  now = new Date(),
): Date | null {
  if (!isSubscriptionLapsed(user, now)) return null;
  if (user.subscriptionStatus === 'TRIAL') return trialEndsAt(user);
  return user.subscriptionExpiresAt ?? now;
}

import { Transform, Type } from 'class-transformer';
import { SourceType } from '@prisma/client';
import {
  IsBoolean,
  IsDateString,
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

export class AlertsQueryDto {
  @IsOptional()
  @IsUUID()
  monitorId?: string;

  @IsOptional()
  @IsUUID()
  sourceId?: string;

  /** Filtre par type de source (MARKETPLACE, FEED, PAGE, GROUP). */
  @IsOptional()
  @IsEnum(SourceType)
  sourceType?: SourceType;

  /** Recherche plein texte (titre, résumé IA, contenu). */
  @IsOptional()
  @IsString()
  @MaxLength(200)
  q?: string;

  /** Ne garder que la publication la plus récente par texte identique. */
  @IsOptional()
  @Transform(({ value }) => {
    if (value === true || value === 'true') return true;
    if (value === false || value === 'false') return false;
    return value;
  })
  @IsBoolean()
  unique?: boolean;

  @IsOptional()
  @IsDateString()
  from?: string;

  @IsOptional()
  @IsString()
  @MaxLength(1024)
  cursor?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number = 1;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit?: number = 20;
}

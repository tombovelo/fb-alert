import { Type } from 'class-transformer';
import {
  IsArray,
  IsBoolean,
  IsEnum,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  IsUrl,
  ArrayMaxSize,
  ArrayMinSize,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { SourceType } from '@prisma/client';

export class CreateMonitorDto {
  @IsUrl({ require_tld: false, require_protocol: true })
  @MaxLength(500)
  url!: string;

  @IsOptional()
  @IsEnum(SourceType)
  type?: SourceType;

  @IsArray()
  @IsString({ each: true })
  @ArrayMinSize(1, {
    message: 'Ajoutez au moins un mot dans « Ce que je cherche ».',
  })
  @ArrayMaxSize(20)
  @MaxLength(100, { each: true })
  keywords!: string[];

  @IsArray()
  @IsString({ each: true })
  @ArrayMinSize(1, {
    message: 'Ajoutez au moins un mot dans « Caractéristiques ».',
  })
  @ArrayMaxSize(20)
  @MaxLength(100, { each: true })
  characteristics!: string[];

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(20)
  characteristicsMin?: number;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  @ArrayMaxSize(20)
  @MaxLength(100, { each: true })
  locations?: string[];

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  @ArrayMaxSize(20)
  @MaxLength(100, { each: true })
  negativeKeywords?: string[];

  @IsOptional()
  @IsNumber()
  @Min(0)
  minPrice?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  maxPrice?: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(1440)
  checkIntervalMinutes?: number;
}

export class SuggestSourcesQueryDto {
  @IsOptional()
  @IsString()
  @MaxLength(100)
  q?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  limit?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  offset?: number;
}

export class SetMonitorTemplateDto {
  @IsBoolean()
  isTemplate!: boolean;
}

export class UpdateMonitorDto {
  @IsOptional()
  @IsUrl({ require_tld: false, require_protocol: true })
  @MaxLength(500)
  url?: string;

  @IsOptional()
  @IsEnum(SourceType)
  type?: SourceType;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  @ArrayMinSize(1, {
    message: 'Ajoutez au moins un mot dans « Ce que je cherche ».',
  })
  @ArrayMaxSize(20)
  @MaxLength(100, { each: true })
  keywords?: string[];

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  @ArrayMinSize(1, {
    message: 'Ajoutez au moins un mot dans « Caractéristiques ».',
  })
  @ArrayMaxSize(20)
  @MaxLength(100, { each: true })
  characteristics?: string[];

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(20)
  characteristicsMin?: number;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  @ArrayMaxSize(20)
  @MaxLength(100, { each: true })
  locations?: string[];

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  @ArrayMaxSize(20)
  @MaxLength(100, { each: true })
  negativeKeywords?: string[];

  @IsOptional()
  @IsNumber()
  @Min(0)
  minPrice?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  maxPrice?: number;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(1440)
  checkIntervalMinutes?: number;
}

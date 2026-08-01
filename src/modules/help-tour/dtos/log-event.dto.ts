import { IsEnum, IsInt, IsObject, IsOptional, IsString, MaxLength, Min } from 'class-validator';
import { GuideEventType } from '../interfaces/guide-tour.interface';

/** Body of `POST /help-tour/event` — a single analytics event. User id comes from the JWT. */
export class LogEventDto {
  @IsString()
  @MaxLength(120)
  slug: string;

  @IsEnum(GuideEventType)
  type: GuideEventType;

  @IsOptional()
  @IsInt()
  @Min(1)
  stepNumber?: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  durationMs?: number;

  @IsOptional()
  @IsObject()
  meta?: Record<string, unknown>;
}

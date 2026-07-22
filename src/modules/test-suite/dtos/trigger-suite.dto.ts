import { Type } from 'class-transformer';
import { IsInt, IsObject, IsOptional, IsString, MaxLength, ValidateNested } from 'class-validator';

/**
 * Routing context an external system sends when it triggers a suite. Every field is
 * optional so a body-less `POST /test-suites/:id/run` — which is what the NOVA UI and the
 * cron scheduler send — behaves exactly as it always has.
 */
export class TriggerContextDto {
  @IsOptional()
  @IsInt()
  @Type(() => Number)
  milestoneId?: number;

  @IsOptional()
  @IsString()
  @MaxLength(50)
  environment?: string;

  @IsOptional()
  @IsString()
  @MaxLength(255)
  areaPath?: string;

  @IsOptional()
  @IsInt()
  @Type(() => Number)
  pipelineId?: number;
}

export class TriggerSuiteDto {
  /** Who is asking. Only 'delta-test' currently causes a result callback. */
  @IsOptional()
  @IsString()
  @MaxLength(50)
  source?: string;

  @IsOptional()
  @IsObject()
  @ValidateNested()
  @Type(() => TriggerContextDto)
  context?: TriggerContextDto;
}

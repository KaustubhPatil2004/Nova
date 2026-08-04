import { IsEnum, IsInt, IsString, MaxLength, Min } from 'class-validator';
import { GuideProgressStatus } from '../interfaces/guide-tour.interface';

/**
 * Body of `POST /help-tour/progress`. Validated by the project's global ValidationPipe (whitelist +
 * transform), exactly like every other DTO. The user id is taken from the JWT, never the body.
 */
export class SaveProgressDto {
  @IsString()
  @MaxLength(120)
  slug: string;

  @IsInt()
  @Min(1)
  currentStep: number;

  @IsEnum(GuideProgressStatus)
  status: GuideProgressStatus;
}

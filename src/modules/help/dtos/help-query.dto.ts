import { IsOptional, IsString, MaxLength } from 'class-validator';

/**
 * Query params for the Help search/list endpoints. Validated by the global ValidationPipe, exactly
 * like every other DTO in the project. `q` is the free-text search term; `category` optionally scopes
 * FAQ/article listings to one category id.
 */
export class HelpSearchQueryDto {
  @IsOptional()
  @IsString()
  @MaxLength(200)
  q?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  category?: string;
}

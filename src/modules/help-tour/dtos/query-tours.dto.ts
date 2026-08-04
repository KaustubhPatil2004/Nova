import { IsOptional, IsString, MaxLength } from 'class-validator';

/** Query params for `GET /help-tour`. `page` optionally scopes the list to one route's tours. */
export class QueryToursDto {
  @IsOptional()
  @IsString()
  @MaxLength(120)
  page?: string;
}

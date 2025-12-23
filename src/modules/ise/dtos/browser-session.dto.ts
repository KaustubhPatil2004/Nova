import { IsString, IsNumber, IsOptional, Min, Max } from 'class-validator';

export class BrowserSessionDto {
  @IsString()
  url?: string;

  @IsOptional()
  @IsNumber()
  @Min(800)
  @Max(2560)
  width?: number = 1280;

  @IsOptional()
  @IsNumber()
  @Min(600)
  @Max(1600)
  height?: number = 800;

  @IsString()
  context: string;

  @IsString()
  actionId: string;
}
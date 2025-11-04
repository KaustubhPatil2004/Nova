import { IsNumber, IsOptional } from 'class-validator';

export class CanvasResizeDto {
  @IsNumber()
  width: number;

  @IsNumber()
  height: number;
}
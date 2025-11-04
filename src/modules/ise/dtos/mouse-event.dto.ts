import { IsNumber, IsString } from 'class-validator';

export class MouseEventDto {
  @IsString()
  type: 'click' | 'mousemove' | 'drag';

  @IsNumber()
  x: number;

  @IsNumber()
  y: number;

  // For drag events
  startX?: number;
  startY?: number;
}
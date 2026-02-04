import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsMongoId, IsOptional, IsString } from 'class-validator';
import { Transform } from 'class-transformer';

export class TestActionOperationDto {

  @ApiProperty({
    description: 'Test action ID',
    example: '507f1f77bcf86cd799439011'
  })
  @IsMongoId()
  id: string;

  @ApiPropertyOptional({
    description: 'New action name (required only for clone)',
    example: 'Click Login Button - Copy'
  })
  @IsString()
  @IsOptional()
  @Transform(({ value }) => value?.trim())
  actionName?: string;

  @ApiPropertyOptional({
    description: 'Description (used only for clone)',
    example: 'Cloned from existing login action'
  })
  @IsString()
  @IsOptional()
  @Transform(({ value }) => value?.trim())
  description?: string;
}

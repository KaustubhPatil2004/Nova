import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsString, IsOptional, IsArray, IsEnum, ValidateNested, IsBoolean, IsNumber } from 'class-validator';
import { Type } from 'class-transformer';

export class SuiteTestCaseDto {
  @ApiProperty({ description: 'Test case ID' })
  @IsString()
  testCaseId: string;

  @ApiProperty({ description: 'Execution order (1-based)' })
  @IsNumber()
  order: number;
}

export class SuiteScheduleDto {
  @ApiProperty({ description: 'Enable/disable schedule' })
  @IsBoolean()
  enabled: boolean;

  @ApiPropertyOptional({ description: 'Cron expression (e.g., "0 2 * * *" for daily at 2 AM)' })
  @IsString()
  @IsOptional()
  cronExpression?: string;

  @ApiPropertyOptional({ description: 'Timezone (e.g., "UTC", "America/New_York")' })
  @IsString()
  @IsOptional()
  timezone?: string;
}

export class CreateSuiteDto {
  @ApiProperty({ description: 'Suite name' })
  @IsString()
  name: string;

  @ApiPropertyOptional({ description: 'Suite description' })
  @IsString()
  @IsOptional()
  description?: string;

  @ApiProperty({ description: 'Test cases to include', type: [SuiteTestCaseDto] })
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => SuiteTestCaseDto)
  testCases: SuiteTestCaseDto[];

  @ApiPropertyOptional({ description: 'Execution order', enum: ['SEQUENTIAL', 'PARALLEL'] })
  @IsEnum(['SEQUENTIAL', 'PARALLEL'])
  @IsOptional()
  executionOrder?: string;

  @ApiPropertyOptional({ description: 'Schedule configuration' })
  @ValidateNested()
  @Type(() => SuiteScheduleDto)
  @IsOptional()
  schedule?: SuiteScheduleDto;
}
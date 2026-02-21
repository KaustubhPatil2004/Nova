import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class SuiteResponseDto {
  @ApiProperty()
  suiteId: string;

  @ApiProperty()
  name: string;

  @ApiPropertyOptional()
  description?: string;

  @ApiProperty()
  testCases: { testCaseId: string; order: number }[];

  @ApiProperty()
  executionOrder: string;

  @ApiProperty()
  schedule: { enabled: boolean; cronExpression?: string; timezone?: string };

  @ApiProperty()
  status: string;

  @ApiPropertyOptional()
  lastRunAt?: Date;

  @ApiPropertyOptional()
  lastRunStatus?: string;

  @ApiProperty()
  createdBy: string;

  @ApiProperty()
  createdAt: Date;

  @ApiPropertyOptional()
  modifiedBy?: string;

  @ApiPropertyOptional()
  modifiedAt?: Date;
}

export class SuiteRunResponseDto {
  @ApiProperty()
  runId: string;

  @ApiProperty()
  suiteId: string;

  @ApiProperty()
  suiteName: string;

  @ApiPropertyOptional()
  pipelineRunId?: number;

  @ApiPropertyOptional()
  pipelineRunUrl?: string;

  @ApiProperty()
  status: string;

  @ApiProperty()
  trigger: string;

  @ApiProperty()
  triggeredBy: string;

  @ApiPropertyOptional()
  startedAt?: Date;

  @ApiPropertyOptional()
  completedAt?: Date;

  @ApiProperty()
  testCaseResults: {
    testCaseId: string;
    testName: string;
    order: number;
    status: string;
    executionId?: string;
    errorMessage?: string;
  }[];

  @ApiPropertyOptional()
  totalTestCases?: number;

  @ApiPropertyOptional()
  passedCount?: number;

  @ApiPropertyOptional()
  failedCount?: number;
}

export class ExecuteSuiteResponseDto {
  @ApiProperty()
  success: boolean;

  @ApiProperty()
  runId: string;

  @ApiProperty()
  message: string;

  @ApiPropertyOptional()
  pipelineRunId?: number;

  @ApiPropertyOptional()
  pipelineRunUrl?: string;
}
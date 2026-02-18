import { IsString } from "class-validator";

export class TestExecutionHistoryDto {
    @IsString()
    id: string;
    @IsString()
    testName:string;
    @IsString()
    status: string;
    @IsString()
    executionStartedAt: string;
    @IsString()
    executionCompletedAt: string;
    @IsString()
    executedBy?: string;
    @IsString()
    browser?: string;
    @IsString()
    trigger?: 'MANUAL' | 'SCHEDULED' | 'CI/CD';
    @IsString()
    executionId?: string;
 }

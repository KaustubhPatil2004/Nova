import { IsString } from "class-validator";

export class ExecutedTestCaseDto {
    @IsString()
    testId: string;
    @IsString()
    testCaseName: string;
    @IsString()
    lastExecutionDate: string;
    @IsString()
    lastExecutionStatus: string;
}
import { Type } from "class-transformer";
import { IsArray, IsOptional, IsString, MaxLength } from "class-validator";
import { TestCaseAction } from "../schema/test-case.schema";

export class UpdateTestCaseDto {
    @IsString()
    testName: string;
    @IsArray()
    @Type(() => TestCaseAction)
    actions: TestCaseAction[];

    @IsOptional()
    @IsString()
    @MaxLength(50)
    workflowId?: string;
}
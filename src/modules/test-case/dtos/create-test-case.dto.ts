import { Schema } from "@nestjs/mongoose";
import { IsOptional, IsString, MaxLength } from "class-validator";
import { TestCaseAction } from "../schema/test-case.schema";

export class CreateTestCaseDto {
    @IsString()
    testName: string;
    actions: TestCaseAction[];

    @IsOptional()
    @IsString()
    @MaxLength(50)
    workflowId?: string;
}

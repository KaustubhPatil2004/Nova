import { Schema } from "@nestjs/mongoose";
import { IsString } from "class-validator";
import { TestCaseAction } from "../schema/test-case.schema";

export class CreateTestCaseDto {
    @IsString()
    testName: string;
    actions: TestCaseAction[];
}

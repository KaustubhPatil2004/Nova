import { Type } from "class-transformer";
import { IsArray, IsDate, IsString } from "class-validator";
import { TestCaseAction } from "../schema/test-case.schema";

export class UpdateTestCaseDto {
    @IsString()
    testName: string;
    @IsArray()
    @Type(() => TestCaseAction)
    actions: TestCaseAction[];
}
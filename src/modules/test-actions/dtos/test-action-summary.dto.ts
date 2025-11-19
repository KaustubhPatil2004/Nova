import { IsString } from "class-validator";
import { TestActionParameter } from "../schema/test-actions.schema";

export class TestActionSummaryDto {
    @IsString()
    id: string;
    @IsString()
    actionName: string;
    parameters?: TestActionParameter[];
}
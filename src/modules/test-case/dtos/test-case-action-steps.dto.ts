import { PlaywrightStep } from "src/modules/test-actions/schema/playwright-step.schema";
import { TestActionParameter } from "src/modules/test-actions/schema/test-actions.schema";

export class TestCaseActionSteps{
    actionId:string;
    paramters:TestActionParameter[];
    steps:PlaywrightStep[];
}

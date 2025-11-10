import { TestCaseAction } from "src/modules/test-case/schema/test-case.schema";

export interface testCaseInterface {
    testId: string;
    testName: string;
    executionId: string|undefined|null;
    actions: TestCaseAction[];
}
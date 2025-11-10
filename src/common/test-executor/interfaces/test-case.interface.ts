import { TestActionInterface } from "src/modules/test-actions/schema/test-actions.schema";

export interface testCaseInterface {
    testId: string;
    testName: string;
    executionId: string|undefined|null;
    actions: TestActionInterface[];
}
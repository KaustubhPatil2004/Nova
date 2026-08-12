import { Page } from "playwright";
import { LocatorDocument } from "src/modules/locators/schema/locators.schema";
import { GlobalPropertiesResponseDto } from "src/modules/resources/dtos/save-gloabl-property.dto";
import { TestActionParameter } from "src/modules/test-actions/schema/test-actions.schema";

export interface ExecutorConfig{
    headless: boolean;
    timeout?: number;
    slowMo: number;
    viewport?: { width: number; height: number };
    recordVideo?: boolean;
    videoDir?: string;

}
export interface ExecutionContext {
    page: Page;
    locators: LocatorDocument | null;
    executionId: string;
    testCaseParameter?: TestActionParameter[];
    actionParameters?: TestActionParameter[];
    localVariables: {[key:string]: string};
    globalVariables?: {[key:string]: string};
    actionContext?:string;
    globalProperties?: GlobalPropertiesResponseDto[];
    actionId: string;
    actionName: string;
    outputVariables?: OutputVariables[]; // ✅ Add this
}

export interface InterpreterResult {
    success: boolean;
    result?: any;
    skipped?: boolean;
    reason?: string;
    error?: any;
    viewportChanged?: { width: number; height: number };
}

export interface PreviousStatementResult{
    stepType: string;
    statementType?:string;
    conditionResult?: boolean;
}

export interface OutputVariables{
    variableName: string;
    actionId: string;
    actionName: string;
    value: any;
}
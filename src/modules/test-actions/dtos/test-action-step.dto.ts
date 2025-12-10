import { LoopConfig, StatementCondition, PlaywrightStep, StepParameter } from "../schema/playwright-step.schema";

export class TestActionStepDto {
    stepOrder: number;
    action: string;
    actionId: string;
    parameters: StepParameter[];
    timestamp: string;
    stepType: 'ACTION' | 'STATEMENT';
    statementType?: string;
    loopConfig?: LoopConfig;
    condition?: StatementCondition;
    body?: PlaywrightStep[];
}
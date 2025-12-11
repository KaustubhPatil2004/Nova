import { Injectable } from '@nestjs/common';
import { ExecutionContext, PreviousStatementResult } from '../interfaces/executor.interface';
import { PlaywrightStep } from 'src/modules/test-actions/schema/playwright-step.schema';
import { ConditionEvaluatorService } from './condition-evaluator.service';
import { BaseExecutor } from '../base/base-executor';

@Injectable()
export class StatementResolverService {
    constructor(
        private readonly conditionEvaluatorService: ConditionEvaluatorService
    ) {}

    async resolve(
        step: PlaywrightStep, 
        context: ExecutionContext,
        baseExecutor: BaseExecutor, 
        interpreterCallback: (step: PlaywrightStep, context: ExecutionContext, baseExecutor: BaseExecutor, previousResult?: PreviousStatementResult) => Promise<void>,
        previousStatementResult?: PreviousStatementResult
    ): Promise<void> {
        switch (step.statementType) {
            case "IF":
                await this.handleIfStatement(step, context, baseExecutor, interpreterCallback);
                break;
            case "LOOP":
                await this.handleLoopStatement(step, context, baseExecutor, interpreterCallback);
                break;
            case "ASSIGNMENT":
                await this.handleAssignmentStatement(step, context);
                break;
            default:
                throw new Error(`Unsupported statement type: ${step.statementType}`);
        }
    }

    private async handleIfStatement(step: PlaywrightStep, context: ExecutionContext, baseExecutor: BaseExecutor, interpreterCallback: (step: PlaywrightStep, context: ExecutionContext, baseExecutor: BaseExecutor, previousResult?: PreviousStatementResult) => Promise<void>): Promise<void> {
        if (!step.condition) {
            throw new Error(`Condition not defined for IF statement at step ${step.stepOrder}`);
        }

        const conditionResult = await this.conditionEvaluatorService.evaluate(step.condition, context);
        
        if (conditionResult && step.body) {
            for (const nestedStep of step.body) {
                await interpreterCallback(nestedStep, context, baseExecutor, { 
                    stepType: "IF", 
                    statementType: "IF", 
                    conditionResult: true 
                });
            }
        }
    }

    private async handleLoopStatement(step: PlaywrightStep, context: ExecutionContext, baseExecutor: BaseExecutor, interpreterCallback: (step: PlaywrightStep, context: ExecutionContext, baseExecutor: BaseExecutor, previousResult?: PreviousStatementResult) => Promise<void>): Promise<void> {
        // Implementation for LOOP statements
    }

    private async handleAssignmentStatement(step: PlaywrightStep, context: ExecutionContext): Promise<void> {
        // Implementation for ASSIGNMENT statements
    }
}
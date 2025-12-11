import { Injectable } from '@nestjs/common';
import { ExecutionContext, InterpreterResult, PreviousStatementResult } from '../interfaces/executor.interface';
import { PlaywrightStep } from 'src/modules/test-actions/schema/playwright-step.schema';
import { ConditionEvaluatorService } from './condition-evaluator.service';
import { BaseExecutor } from '../base/base-executor';

@Injectable()
export class StatementResolverService {
    constructor(
        private readonly conditionEvaluatorService: ConditionEvaluatorService
    ) { }

    async resolve(
        step: PlaywrightStep,
        context: ExecutionContext,
        baseExecutor: BaseExecutor,
        interpreterCallback: (step: PlaywrightStep, context: ExecutionContext, baseExecutor: BaseExecutor, previousResult?: PreviousStatementResult) => Promise<InterpreterResult>,
        previousStatementResult?: PreviousStatementResult
    ): Promise<boolean> {
        switch (step.statementType) {
            case "IF":
                return await this.handleIfStatement(step, context, baseExecutor, interpreterCallback);
            case "ELSE_IF":
                return await this.handleElseIfStatement(step, context, baseExecutor, interpreterCallback, previousStatementResult);
            case "ELSE":
                return await this.handleElseStatement(step, context, baseExecutor, interpreterCallback, previousStatementResult);
            case "LOOP":
                return await this.handleLoopStatement(step, context, baseExecutor, interpreterCallback);
            case "ASSIGNMENT":
                return await this.handleAssignmentStatement(step, context);
            default:
                throw new Error(`Unsupported statement type: ${step.statementType}`);
        }
    }

    private async handleIfStatement(step: PlaywrightStep, context: ExecutionContext, baseExecutor: BaseExecutor, interpreterCallback: (step: PlaywrightStep, context: ExecutionContext, baseExecutor: BaseExecutor, previousResult?: PreviousStatementResult) => Promise<InterpreterResult>): Promise<boolean> {
        if (!step.condition) {
            throw new Error(`Condition not defined for IF statement at step ${step.stepOrder}`);
        }

        const conditionResult = await this.conditionEvaluatorService.evaluate(step.condition, context);

        if (conditionResult && step.body) {
            let previousStatementResult: PreviousStatementResult = {
                stepType: "STATEMENT",
                statementType: "IF",
                conditionResult: true
            };
            for (const nestedStep of step.body) {
                const result = await interpreterCallback(nestedStep, context, baseExecutor, previousStatementResult);
                previousStatementResult = {
                    stepType: nestedStep.stepType,
                    statementType: nestedStep.statementType,
                    conditionResult: result.success ? true : false
                };
            }
        }
        return conditionResult;
    }

    private async handleElseIfStatement(step: PlaywrightStep, context: ExecutionContext, baseExecutor: BaseExecutor, interpreterCallback: (step: PlaywrightStep, context: ExecutionContext, baseExecutor: BaseExecutor, previousResult?: PreviousStatementResult) => Promise<InterpreterResult>, previousStatementResult?: PreviousStatementResult): Promise<boolean> {
        if ((previousStatementResult?.statementType === "IF" || previousStatementResult?.statementType === "ELSE_IF") && !previousStatementResult.conditionResult) {
            if (!step.condition) {
                throw new Error(`Condition not defined for IF statement at step ${step.stepOrder}`);
            }

            const conditionResult = await this.conditionEvaluatorService.evaluate(step.condition, context);

            if (conditionResult && step.body) {
                let previousStatementResult: PreviousStatementResult = {
                    stepType: "STATEMENT",
                    statementType: "ELSE_IF",
                    conditionResult: true
                };
                for (const nestedStep of step.body) {
                    const result = await interpreterCallback(nestedStep, context, baseExecutor, previousStatementResult);
                    previousStatementResult = {
                        stepType: nestedStep.stepType,
                        statementType: nestedStep.statementType,
                        conditionResult: result.success ? true : false
                    };
                }
            }
            return conditionResult;
        }
        return false;
    }

    private async handleElseStatement(step: PlaywrightStep, context: ExecutionContext, baseExecutor: BaseExecutor, interpreterCallback: (step: PlaywrightStep, context: ExecutionContext, baseExecutor: BaseExecutor, previousResult?: PreviousStatementResult) => Promise<InterpreterResult>, previousStatementResult?: PreviousStatementResult): Promise<boolean> {
        if ((previousStatementResult?.statementType === "IF" || previousStatementResult?.statementType === "ELSE_IF") && !previousStatementResult.conditionResult) {
            if (step.body) {
                let previousStatementResult: PreviousStatementResult = {
                    stepType: "STATEMENT",
                    statementType: "ELSE",
                    conditionResult: true
                };
                for (const nestedStep of step.body) {
                    const result = await interpreterCallback(nestedStep, context, baseExecutor, previousStatementResult);
                    previousStatementResult = {
                        stepType: nestedStep.stepType,
                        statementType: nestedStep.statementType,
                        conditionResult: result.success ? true : false
                    };
                }
            }
            return true;
        }
        return false;
    }


    private async handleLoopStatement(step: PlaywrightStep, context: ExecutionContext, baseExecutor: BaseExecutor, interpreterCallback: (step: PlaywrightStep, context: ExecutionContext, baseExecutor: BaseExecutor, previousResult?: PreviousStatementResult) => Promise<InterpreterResult>): Promise<boolean> {
        // Implementation for LOOP statements
        return true;
    }

    private async handleAssignmentStatement(step: PlaywrightStep, context: ExecutionContext): Promise<boolean> {
        // Implementation for ASSIGNMENT statements
        return true;
    }
}
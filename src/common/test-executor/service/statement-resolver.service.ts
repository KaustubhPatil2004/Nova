import { Injectable } from '@nestjs/common';
import { ExecutionContext, InterpreterResult, PreviousStatementResult } from '../interfaces/executor.interface';
import { PlaywrightStep } from 'src/modules/test-actions/schema/playwright-step.schema';
import { ConditionEvaluatorService } from './condition-evaluator.service';
import { BaseExecutor } from '../base/base-executor';
import { TestActionParameter } from 'src/modules/test-actions/schema/test-actions.schema';
import { CommonUtils } from '../utils/common.utils';
import { WebSocket } from 'ws';

@Injectable()
export class StatementResolverService {
    private webSocketClient?: WebSocket;
    constructor(
        private readonly conditionEvaluatorService: ConditionEvaluatorService
    ) { }

    async resolve(
        step: PlaywrightStep,
        context: ExecutionContext,
        baseExecutor: BaseExecutor,
        interpreterCallback: (step: PlaywrightStep, context: ExecutionContext, baseExecutor: BaseExecutor, previousResult?: PreviousStatementResult, webSocketClient?: WebSocket) => Promise<InterpreterResult>,
        previousStatementResult?: PreviousStatementResult,
        webSocketClient?: WebSocket
    ): Promise<boolean> {
        this.webSocketClient = webSocketClient;
        switch (step.statementType) {
            case "IF":
                return await this.handleIfStatement(step, context, baseExecutor, interpreterCallback);
            case "ELSE_IF":
                return await this.handleElseIfStatement(step, context, baseExecutor, interpreterCallback, previousStatementResult);
            case "ELSE":
                return await this.handleElseStatement(step, context, baseExecutor, interpreterCallback, previousStatementResult);
            case "FOR_LOOP":
                return await this.handleForLoopStatement(step, context, baseExecutor, interpreterCallback);
            case "FOR_EACH":
                return await this.handleForEachLoopStatement(step, context, baseExecutor, interpreterCallback);
            case "WHILE_LOOP":
                return await this.handleWhileLoopStatement(step, context, baseExecutor, interpreterCallback);
            case "ASSIGNMENT":
                return await this.handleAssignmentStatement(step, context);
            default:
                throw new Error(`Unsupported statement type: ${step.statementType}`);
        }
    }

    private async handleIfStatement(step: PlaywrightStep, context: ExecutionContext, baseExecutor: BaseExecutor, interpreterCallback: (step: PlaywrightStep, context: ExecutionContext, baseExecutor: BaseExecutor, previousResult?: PreviousStatementResult, webSocketClient?: WebSocket) => Promise<InterpreterResult>): Promise<boolean> {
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
                const result = await interpreterCallback(nestedStep, context, baseExecutor, previousStatementResult,this.webSocketClient);
                previousStatementResult = {
                    stepType: nestedStep.stepType,
                    statementType: nestedStep.statementType,
                    conditionResult: result.success ? true : false
                };
                if(result.success === false && result.error){
                    result.error.stepOrder = result.error.stepOrder || nestedStep?.stepOrder;
                    throw result.error || new Error(`Execution failed for step ${nestedStep?.stepOrder} inside IF statement at step ${step?.stepOrder}`);
                }
            }
        }
        return conditionResult;
    }

    private async handleElseIfStatement(step: PlaywrightStep, context: ExecutionContext, baseExecutor: BaseExecutor, interpreterCallback: (step: PlaywrightStep, context: ExecutionContext, baseExecutor: BaseExecutor, previousResult?: PreviousStatementResult, webSocketClient?: WebSocket) => Promise<InterpreterResult>, previousStatementResult?: PreviousStatementResult): Promise<boolean> {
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
                    const result = await interpreterCallback(nestedStep, context, baseExecutor, previousStatementResult, this.webSocketClient);
                    previousStatementResult = {
                        stepType: nestedStep.stepType,
                        statementType: nestedStep.statementType,
                        conditionResult: result.success ? true : false
                    };
                    if(result.success === false && result.error){
                        result.error.stepOrder = result.error.stepOrder || nestedStep?.stepOrder;
                        throw result.error || new Error(`Execution failed for step ${nestedStep?.stepOrder} inside ELSE_IF statement at step ${step?.stepOrder}`);
                    }
                }
            }
            return conditionResult;
        }
        return false;
    }

    private async handleElseStatement(step: PlaywrightStep, context: ExecutionContext, baseExecutor: BaseExecutor, interpreterCallback: (step: PlaywrightStep, context: ExecutionContext, baseExecutor: BaseExecutor, previousResult?: PreviousStatementResult, webSocketClient?: WebSocket) => Promise<InterpreterResult>, previousStatementResult?: PreviousStatementResult): Promise<boolean> {
        if ((previousStatementResult?.statementType === "IF" || previousStatementResult?.statementType === "ELSE_IF") && !previousStatementResult.conditionResult) {
            if (step.body) {
                let previousStatementResult: PreviousStatementResult = {
                    stepType: "STATEMENT",
                    statementType: "ELSE",
                    conditionResult: true
                };
                for (const nestedStep of step.body) {
                    const result = await interpreterCallback(nestedStep, context, baseExecutor, previousStatementResult, this.webSocketClient);
                    previousStatementResult = {
                        stepType: nestedStep.stepType,
                        statementType: nestedStep.statementType,
                        conditionResult: result.success ? true : false
                    };
                    if(result.success === false && result.error){
                        result.error.stepOrder = result.error.stepOrder || nestedStep?.stepOrder;
                        throw result.error || new Error(`Execution failed for step ${nestedStep.stepOrder} inside ELSE_IF statement at step ${step.stepOrder}`);
                    }
                }
            }
            return true;
        }
        return false;
    }


    private async handleForLoopStatement(step: PlaywrightStep, context: ExecutionContext, baseExecutor: BaseExecutor, interpreterCallback: (step: PlaywrightStep, context: ExecutionContext, baseExecutor: BaseExecutor, previousResult?: PreviousStatementResult, webSocketClient?: WebSocket) => Promise<InterpreterResult>): Promise<boolean> {
        // Implementation for FOR_LOOP statements
        const startValue = step.loopConfig?.start || 0;
        const endValue = step.loopConfig?.end || 0;
        const stepValue = step.loopConfig?.step || 1;
        const iteratorName = step.loopConfig?.iterator || "i";
        if((startValue > endValue && stepValue >= 0) || (startValue < endValue && stepValue <=0) || (startValue === endValue && stepValue ===0)){
            return false;
        }
        for (let i = startValue; (stepValue > 0) ? i <= endValue : i >= endValue; i += stepValue) {
            context.localVariables[iteratorName] = i.toString();
            const testActionParameter:TestActionParameter = {
                name: iteratorName,
                paramType: "local",
                value: i.toString(),
                type: "NUMBER",
                description: `Loop iterator variable ${iteratorName}`
            }
            context.testCaseParameter?.push(testActionParameter);
            if (step.body) {
                let previousStatementResult: PreviousStatementResult = {
                    stepType: "STATEMENT",
                    statementType: "FOR_LOOP",
                    conditionResult: true
                };
                for (const nestedStep of step.body) {
                    const result = await interpreterCallback(nestedStep, context, baseExecutor, previousStatementResult, this.webSocketClient);
                    previousStatementResult = {
                        stepType: nestedStep.stepType,
                        statementType: nestedStep.statementType,
                        conditionResult: result.success ? true : false
                    };
                    if(result.success === false && result.error){
                        result.error.stepOrder = result.error?.stepOrder || nestedStep?.stepOrder;
                        throw result.error || new Error(`Execution failed for step ${nestedStep?.stepOrder} inside ELSE_IF statement at step ${step?.stepOrder}`);
                    }
                }
            }
            context.testCaseParameter?.pop();
        }
        delete context.localVariables[iteratorName];


        return true;
    }
    
    private async handleForEachLoopStatement(step: PlaywrightStep, context: ExecutionContext, baseExecutor: BaseExecutor, interpreterCallback: (step: PlaywrightStep, context: ExecutionContext, baseExecutor: BaseExecutor, previousResult?: PreviousStatementResult, webSocketClient?: WebSocket) => Promise<InterpreterResult>): Promise<boolean> {
        // Implementation for FOR_LOOP statements
        let collectionValues:string[] = [];
        if(step.loopConfig?.collectionType === "PARAMETER"){
            const param = CommonUtils.getParameterValue({name: step.loopConfig?.collection || "", type: "PARAMETER", value: step.loopConfig?.collection || ""}, context);
            if(param){
                collectionValues = param.split(",").map(v => v.trim());
            }
        } else {
            if(step.loopConfig?.collection){
                collectionValues = step.loopConfig?.collection.split(",").map(v => v.trim());
            }
        }
        const iteratorName = step.loopConfig?.itemVariable || "item";
        if(collectionValues.length === 0){
            return false;
        }
        for (const item of collectionValues) {
            context.localVariables[iteratorName] = item;
            const testActionParameter:TestActionParameter = {
                name: iteratorName,
                paramType: "local",
                value: item,
                type: "STRING",
                description: `Loop iterator variable ${iteratorName}`
            }
            context.testCaseParameter?.push(testActionParameter);
            if (step.body) {
                let previousStatementResult: PreviousStatementResult = {
                    stepType: "STATEMENT",
                    statementType: "FOR_EACH",
                    conditionResult: true
                };
                for (const nestedStep of step.body) {
                    const result = await interpreterCallback(nestedStep, context, baseExecutor, previousStatementResult, this.webSocketClient);
                    previousStatementResult = {
                        stepType: nestedStep.stepType,
                        statementType: nestedStep.statementType,
                        conditionResult: result.success ? true : false
                    };
                    if(result.success === false && result.error){
                        result.error.stepOrder = result.error?.stepOrder || nestedStep.stepOrder;
                        throw result.error || new Error(`Execution failed for step ${nestedStep.stepOrder} inside ELSE_IF statement at step ${step.stepOrder}`);
                    }
                }
            }
            context.testCaseParameter?.pop();
        }
        delete context.localVariables[iteratorName];
        return true;
    }
    
    private async handleWhileLoopStatement(step: PlaywrightStep, context: ExecutionContext, baseExecutor: BaseExecutor, interpreterCallback: (step: PlaywrightStep, context: ExecutionContext, baseExecutor: BaseExecutor, previousResult?: PreviousStatementResult, webSocketClient?: WebSocket) => Promise<InterpreterResult>): Promise<boolean> {
        // Implementation for FOR_LOOP statements
        if(!step.condition){
            throw new Error(`Condition not defined for WHILE_LOOP statement at step ${step.stepOrder}`);
        }
        let condition =  await this.conditionEvaluatorService.evaluate(step.condition, context);
        if(!condition){
            return false;
        }
        while (condition) {
            if (step.body) {
                let previousStatementResult: PreviousStatementResult = {
                    stepType: "STATEMENT",
                    statementType: "FOR_EACH",
                    conditionResult: true
                };
                for (const nestedStep of step.body) {
                    const result = await interpreterCallback(nestedStep, context, baseExecutor, previousStatementResult, this.webSocketClient);
                    previousStatementResult = {
                        stepType: nestedStep.stepType,
                        statementType: nestedStep.statementType,
                        conditionResult: result.success ? true : false
                    };
                    if(result.success === false && result.error){
                        result.error.stepOrder = result.error?.stepOrder || nestedStep.stepOrder;
                        throw result.error || new Error(`Execution failed for step ${nestedStep.stepOrder} inside ELSE_IF statement at step ${step.stepOrder}`);
                    }
                }
            }
            condition =  await this.conditionEvaluatorService.evaluate(step.condition, context);
        }
        return true;
    }

    private async handleAssignmentStatement(step: PlaywrightStep, context: ExecutionContext): Promise<boolean> {
        // Implementation for ASSIGNMENT statements
        return true;
    }
}
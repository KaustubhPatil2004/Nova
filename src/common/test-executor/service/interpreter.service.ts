import { Injectable } from '@nestjs/common';
import { ExecutionContext, InterpreterResult, PreviousStatementResult } from '../interfaces/executor.interface';
import { PlaywrightStep } from 'src/modules/test-actions/schema/playwright-step.schema';
import { StatementResolverService } from './statement-resolver.service';
import { BaseExecutor } from '../base/base-executor';
import { WebSocket } from 'ws';

@Injectable()
export class InterpreterService {
    constructor(
        private readonly statementResolverService: StatementResolverService
    ) {}

    async interpret(step: PlaywrightStep, context: ExecutionContext,baseExecutor: BaseExecutor, previousStatementResult?: PreviousStatementResult, webSocketClient?: WebSocket): Promise<InterpreterResult> {
        try {
            let isStepExecuted = true;
            let viewportChanged: { width: number; height: number } | undefined;
            if (step.stepType === "STATEMENT") {
                isStepExecuted = await this.statementResolverService.resolve(step, context, baseExecutor, this.interpret.bind(this), previousStatementResult, webSocketClient);
            } else {
                const stepResult = await baseExecutor.executeStep(step,context);
                if (stepResult?.viewportChanged) {
                    viewportChanged = stepResult.viewportChanged;
                    if (webSocketClient && webSocketClient.readyState === WebSocket.OPEN) {
                        webSocketClient.send(JSON.stringify({ type: 'viewportChanged', ...stepResult.viewportChanged }));
                    }
                }
            }
            if(webSocketClient && webSocketClient.readyState === WebSocket.OPEN) {
                const message = {
                    type: 'stepExecutionResult',
                    stepOrder: step.stepOrder,
                    success: isStepExecuted,
                    error: null
                }
                webSocketClient.send(JSON.stringify(message));
            }
            return { success: isStepExecuted, viewportChanged };
        } catch (error : any) {
            if(webSocketClient && webSocketClient.readyState === WebSocket.OPEN) {
                const message = {
                    type: 'stepExecutionResult',
                    stepOrder: step.stepOrder,
                    success: false,
                    error: error.message || 'Step execution failed'
                }
                webSocketClient.send(JSON.stringify(message));
            }
            // return { success: false, error };
            throw error;
        }
    }
}
import { Injectable } from '@nestjs/common';
import { ExecutionContext, InterpreterResult, PreviousStatementResult } from '../interfaces/executor.interface';
import { PlaywrightStep } from 'src/modules/test-actions/schema/playwright-step.schema';
import { StatementResolverService } from './statement-resolver.service';
import { BaseExecutor } from '../base/base-executor';

@Injectable()
export class InterpreterService {
    constructor(
        private readonly statementResolverService: StatementResolverService
    ) {}

    async interpret(step: PlaywrightStep, context: ExecutionContext,baseExecutor: BaseExecutor, previousStatementResult?: PreviousStatementResult): Promise<InterpreterResult> {
        try {
            let isStepExecuted = true;
            if (step.stepType === "STATEMENT") {
                isStepExecuted = await this.statementResolverService.resolve(step, context, baseExecutor, this.interpret.bind(this), previousStatementResult);
            } else {
                await baseExecutor.executeStep(step,context);
            }
            return { success: isStepExecuted };
        } catch (error) {
            return { success: false, error };
        }
    }
}
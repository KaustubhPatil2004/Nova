import { Module } from '@nestjs/common';
import { ActionUtils } from './utils/action.utils';
import { LocatorModule } from '../../modules/locators/locator.module'; // Adjust path as needed
import { TestActionsModule } from '../../modules/test-actions/test-actions.module'; // Adjust path as needed
import { TestExecutorService } from './service/test-executor.service';
import { ConditionEvaluatorService } from './service/condition-evaluator.service';
import { InterpreterService } from './service/interpreter.service';
import { StatementResolverService } from './service/statement-resolver.service';
import { AssertionUtils } from './utils/assertion.utils';

@Module({
    imports: [
        LocatorModule,     // ✅ Import to access LocatorService
        TestActionsModule  // ✅ Import to access TestActionsService
    ],
    providers: [
        TestExecutorService,
        InterpreterService,
        StatementResolverService,
        ConditionEvaluatorService,
        ActionUtils,
        AssertionUtils,
    ],
    exports: [
        TestExecutorService,
        InterpreterService,
        StatementResolverService,
        ConditionEvaluatorService
    ]
})
export class TestExecutorModule { }

import { Module } from '@nestjs/common';
import { ActionUtils } from './utils/action.utils';
import { LocatorModule } from '../../modules/locators/locator.module'; // Adjust path as needed
import { TestActionsModule } from '../../modules/test-actions/test-actions.module'; // Adjust path as needed
import { TestExecutorService } from './service/test-executor.service';
import { ConditionEvaluatorService } from './service/condition-evaluator.service';
import { InterpreterService } from './service/interpreter.service';
import { StatementResolverService } from './service/statement-resolver.service';
import { AssertionUtils } from './utils/assertion.utils';
import { ApiModule } from 'src/modules/api/api.module';
import { FileStorageModule } from 'src/modules/file-storage/file-storage.module';
import { EncryptionService } from './service/encryption.service';
import { ResourcesModule } from 'src/modules/resources/resources.module';
import { AccessControlService } from './service/access-control.service';

@Module({
    imports: [
        LocatorModule,     // ✅ Import to access LocatorService
        TestActionsModule,  // ✅ Import to access TestActionsService
        ApiModule, // ✅ Import to access ApiService
        FileStorageModule, // ✅ Import to access FileStorageService
        ResourcesModule, // ✅ Import to access GlobalPropertiesService
    ],
    providers: [
        TestExecutorService,
        InterpreterService,
        StatementResolverService,
        ConditionEvaluatorService,
        EncryptionService,
        AccessControlService,
        ActionUtils,
        AssertionUtils,
    ],
    exports: [
        TestExecutorService,
        InterpreterService,
        StatementResolverService,
        ConditionEvaluatorService,
        EncryptionService,
        AccessControlService
    ]
})
export class TestExecutorModule { }

import { Module } from '@nestjs/common';
import { ActionUtils } from './utils/action.utils';
import { LocatorModule } from '../../modules/locators/locator.module'; // Adjust path as needed
import { TestActionsModule } from '../../modules/test-actions/test-actions.module'; // Adjust path as needed
import { TestExecutorService } from './service/test-executor.service';

@Module({
    imports: [
        LocatorModule,     // ✅ Import to access LocatorService
        TestActionsModule  // ✅ Import to access TestActionsService
    ],
    providers: [
        TestExecutorService,
        // ActionUtils        // ✅ Provide ActionUtils
    ],
    exports: [TestExecutorService] // ✅ Export services for external use
})
export class TestExecutorModule {}
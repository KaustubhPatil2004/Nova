import { Injectable } from '@nestjs/common';
import { LocatorService } from 'src/modules/locators/services/locator.service';
import { TestActionsService } from 'src/modules/test-actions/services/test-actions.service';
import { BaseExecutor } from '../base/base-executor';
import { testCaseInterface } from '../interfaces/test-case.interface';

@Injectable()
export class TestExecutorService {
    constructor(
        private readonly locatorService: LocatorService,
        private readonly testActionService: TestActionsService
    ) {}

    async executeTestCase(testCase: testCaseInterface): Promise<any> {
        try {
            console.log(`🚀 Starting execution for test case: ${testCase.testName}`);
            
            // ✅ Create BaseExecutor with all required dependencies
            const executor = new BaseExecutor(
                testCase,
                this.locatorService,
                this.testActionService
            );
            
            // Execute the test case
            const result = await executor.executeTestCase();
            
            console.log(`✅ Test case execution completed: ${testCase.testName}`);
            await executor.closeBrowser();
            return {
                executionId: testCase.executionId,
                status: 'SUCCESS',
                testName: testCase.testName,
                result: result
            };
            
        } catch (error) {
            console.error(`❌ Test case execution failed: ${testCase.testName}`, error);
            return {
                executionId: testCase.executionId,
                status: 'FAILED',
                testName: testCase.testName,
                error: error.message
            };
        }
    }
}
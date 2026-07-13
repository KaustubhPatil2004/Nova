import { Injectable } from '@nestjs/common';
import { LocatorService } from 'src/modules/locators/services/locator.service';
import { TestActionsService } from 'src/modules/test-actions/services/test-actions.service';
import { BaseExecutor } from '../base/base-executor';
import { testCaseInterface } from '../interfaces/test-case.interface';
import { TestExecutionLog } from 'src/modules/test-reports/schema/test-execution-log.schema';
import { InterpreterService } from './interpreter.service';
import { ApiService } from 'src/modules/api/services/api.service';
import { FileStorageService } from 'src/modules/file-storage/service/file-storage.service';
import { GlobalPropertiesService } from 'src/modules/resources/service/global-properties.service';
import { JwtPayload } from 'src/auth/jwt-payload.interface';

@Injectable()
export class TestExecutorService {
    private runningExecutions: Map<string, BaseExecutor> = new Map();
    constructor(
        private readonly locatorService: LocatorService,
        private readonly testActionService: TestActionsService,
        private readonly interpreterService: InterpreterService,
        private readonly testApiService: ApiService,
        private readonly fileStorageService: FileStorageService,
        private readonly globalPropertiesService: GlobalPropertiesService,
    ) { }

    async executeTestCase(testCase: testCaseInterface, jwtPayload: JwtPayload): Promise<any> {
        const executionStartedAt = new Date();
        let executionLog: TestExecutionLog;
        try {
            console.log(`🚀 Starting execution for test case: ${testCase.testName}`);

            // ✅ Create BaseExecutor with all required dependencies
            const executor = new BaseExecutor(
                testCase,
                this.locatorService,
                this.testActionService,
                this.interpreterService,
                this.testApiService,
                this.fileStorageService,
                this.globalPropertiesService
            );
            this.runningExecutions.set(testCase.testId, executor);
            // Execute the test case
            const result = await executor.executeTestCase(jwtPayload);
            const executionCompletedAt = new Date();
            console.log(`✅ Test case execution completed: ${testCase.testName}`);
            await executor.closeBrowser();

            if (result.status === 'SUCCESS') {
                executionLog = {
                    executionId: testCase.executionId,
                    status: 'PASSED',
                    testName: testCase.testName,
                    testCaseId: testCase.testId,
                    executionStartedAt: executionStartedAt,
                    executionCompletedAt: executionCompletedAt

                };
            } else {
                executionLog = {
                    executionId: testCase.executionId,
                    status: 'FAILED',
                    testName: testCase.testName,
                    testCaseId: testCase.testId,
                    executionStartedAt: executionStartedAt,
                    executionCompletedAt: executionCompletedAt,
                    errorDetails: result.errorDetails
                };
            }


        } catch (executionError) {
            console.error(`❌ Test case execution failed: ${testCase.testName}`, executionError);
            executionLog = {
                executionId: testCase.executionId,
                status: 'FAILED',
                testName: testCase.testName,
                testCaseId: testCase.testId,
                executionStartedAt: executionStartedAt,
                executionCompletedAt: new Date(),
                errorDetails: {
                    failedStepNo: -1,
                    failedAction: "UNKNOWN",
                    errorMessage: (executionError as any).message
                }
            };
        }
        return executionLog;
    }

    async abortTestCaseExecution(testCaseId: string): Promise<boolean> {
        const executor = this.runningExecutions.get(testCaseId);
        if (executor) {
            try {
                await executor.abortExecution();
                return true;
            } catch (error : any) {
                console.error(`Error aborting execution for test case ${testCaseId}:`, error);
                return false;
            } finally {
                this.runningExecutions.delete(testCaseId);
            }
        }
        return false;
    }

    async deleteTestCaseExecutionRecord(testCaseId: string): Promise<void> {
        this.runningExecutions.delete(testCaseId);
    }
}
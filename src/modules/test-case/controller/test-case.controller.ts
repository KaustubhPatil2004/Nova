import { Body, Controller, Get, Param, Post } from "@nestjs/common";
import { TestCaseService } from "../service/test-case.service";
import { CreateTestCaseDto } from "../dtos/create-test-case.dto";
import { TestActionDocument } from "src/modules/test-actions/schema/test-actions.schema";
import { TestActionsService } from "src/modules/test-actions/services/test-actions.service";
import { TestCaseSchema } from "../schema/test-case.schema";
import { TestExecutorService } from "src/common/test-executor/service/test-executor.service";

@Controller("test-cases")
export class TestCaseController {
    constructor(
        private readonly testCaseService: TestCaseService,
        private readonly testExecutorService: TestExecutorService
    ) { }

    @Get("all")
    async getAllTestCases(): Promise<any> {
        const response = await this.testCaseService.getAllTestCases();
        return response;
    }

    @Post("create")
    async createTestCase(@Body() createTestCaseDto: CreateTestCaseDto): Promise<any> {
        const testCase: TestCaseSchema = new TestCaseSchema();
        testCase.testName = createTestCaseDto.testName;
        testCase.actions = createTestCaseDto.actions;
        return await this.testCaseService.createTestCase(testCase);
    }

    @Get(":testId")
    async getTestCaseById(@Param("testId") testId: string): Promise<any> {
        const response = await this.testCaseService.getTestCaseById(testId);
        return response;
    }

    @Post(":testId/execute")
    async executeTestCase(@Param('testId') testId: string, @Body() executionOptions?: any): Promise<any> {
        try {
            console.log(`🚀 Controller: Executing test case ${testId}`);
            const testCase = await this.testCaseService.getTestCaseById(testId);
            if (!testCase) {
                return {
                    success: false,
                    message: 'Test case not found'
                };
            }
            const testCaseForExecution = {
                testName: testCase.testName,
                testId: testCase.testId,
                actions: testCase.actions,
                executionId: `exec-${testCase.testId}-${Date.now()}`,
                ...executionOptions
            };

            console.log('🔧 Controller: Test case prepared for execution:', testCaseForExecution);
            const executionResult = await this.testExecutorService.executeTestCase(testCaseForExecution);

            return {
                success: true,
                data: executionResult,
                message: 'Test case execution initiated'
            };

        } catch (error) {
            console.error('❌ Controller: Execution error:', error);
            return {
                success: false,
                message: error.message,
                error: process.env.NODE_ENV === 'development' ? error.stack : undefined
            };
        }
    }
}
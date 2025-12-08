import { Body, ConflictException, Controller, Get, HttpCode, NotFoundException, Param, Post, Put } from "@nestjs/common";
import { TestCaseService } from "../service/test-case.service";
import { CreateTestCaseDto } from "../dtos/create-test-case.dto";
import { TestActionDocument } from "src/modules/test-actions/schema/test-actions.schema";
import { TestActionsService } from "src/modules/test-actions/services/test-actions.service";
import { TestCaseSchema } from "../schema/test-case.schema";
import { TestExecutorService } from "src/common/test-executor/service/test-executor.service";
import { UpdateTestCaseDto } from "../dtos/update-test-case.dto";
import { TestCaseActionSteps } from "../dtos/test-case-action-steps.dto";

@Controller("test-cases")
export class TestCaseController {
    constructor(
        private readonly testCaseService: TestCaseService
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
        try {
            return await this.testCaseService.createTestCase(testCase);
        } catch (error) {
            if (error.statusCode && error.statusCode === 409) {
                throw new ConflictException(error.message);
            }
        }
    }

    @Get("executed")
    async getExecutedTestCases(): Promise<any> {
        const response = await this.testCaseService.getExecutedTestCases();
        if(!response || response.length === 0) {
            return [];
        }
        return response;
    }

    @Get(":testId")
    async getTestCaseById(@Param("testId") testId: string): Promise<any> {
        const response = await this.testCaseService.getTestCaseById(testId);
        return response;
    }

    @Post(":testId/execute")
    @HttpCode(200)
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
            if (!testCase.actions || testCase.actions.length === 0) {
                return {
                    success: false,
                    message: 'No actions defined in the test case to execute'
                };
            }
            switch (testCase.status) {
                case 'INACTIVE':
                    return {
                        success: false,
                        message: 'Test case is inactive and cannot be executed'
                    };
                case 'EDITING':
                    return {
                        success: false,
                        message: 'Test case is being edited. Please finalize edits before execution'
                    };
                case 'IN_PROGRESS':
                    return {
                        success: false,
                        message: 'Test case execution is already in progress'
                    };
            }
            const testCaseForExecution = {
                testName: testCase.testName,
                testId: testId,
                actions: testCase.actions,
                executionId: `exec-${testId}-${Date.now()}`,
                ...executionOptions
            };

            console.log('🔧 Controller: Test case prepared for execution:', testCaseForExecution);
            // const executionResult = await this.testExecutorService.executeTestCase(testCaseForExecution);
            this.testCaseService.executeTestCase(testCaseForExecution);

            return {
                success: true,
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

    @Post(":testId/abort")
    @HttpCode(200)
    async abortTestCaseExecution(@Param('testId') testId: string): Promise<any> {
        try {
            console.log(`🚀 Controller: Aborting execution for test case ${testId}`)
            const result = await this.testCaseService.abortTestCaseExecution(testId)
            if (result) {
                return {
                    success: true,
                    message: 'Test case execution aborted successfully'
                };
            } else {
                return {
                    success: false,
                    message: 'Failed to abort test case execution'
                };
            }
        } catch (error) {
            console.error('❌ Controller: Abort execution error:', error);
            return {
                success: false,
                message: error.message,
                error: process.env.NODE_ENV === 'development' ? error.stack : undefined
            };
        }
    }

    @Put(":testId")
    async updateTestCase(@Param("testId") testId: string, @Body() updateData: UpdateTestCaseDto): Promise<any> {
        const response = await this.testCaseService.updateTestCase(testId, updateData);
        if (response) {
            return {
                success: true,
                message: "Test case updated successfully",
                data: response
            };
        }
        else {
            throw new NotFoundException({
                success: false,
                message: "Test case not found for id " + testId
            });
        }
    }

    @Get(":testId/actions/steps")
    async getTestCaseActionsSteps(@Param("testId") testId: string): Promise<TestActionDocument[]> {
        const response = await this.testCaseService.getTestCaseActionsSteps(testId);
        return response;
    }

}
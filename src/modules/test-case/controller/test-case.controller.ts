import { Body, ConflictException, Controller, Get, HttpCode, NotFoundException, Param, Post, Put, Req } from "@nestjs/common";
import { ApiTags, ApiOperation, ApiResponse, ApiParam, ApiBody } from "@nestjs/swagger";
import { TestCaseService } from "../service/test-case.service";
import { CreateTestCaseDto } from "../dtos/create-test-case.dto";
import { TestActionDocument } from "src/modules/test-actions/schema/test-actions.schema";
import { TestCaseSchema } from "../schema/test-case.schema";
import { UpdateTestCaseDto } from "../dtos/update-test-case.dto";
import { JwtPayload } from "src/auth/jwt-payload.interface";

@ApiTags('test-cases')
@Controller("test-cases")
export class TestCaseController {
    constructor(
        private readonly testCaseService: TestCaseService
    ) { }

    @Get("all")
    @ApiOperation({
        summary: 'Get all test cases',
        description: 'Retrieves all test cases from the database'
    })
    @ApiResponse({
        status: 200,
        description: 'Successfully retrieved all test cases',
        schema: {
            example: [
                {
                    _id: '507f1f77bcf86cd799439011',
                    testName: 'Login Test',
                    actions: [],
                    status: 'ACTIVE'
                }
            ]
        }
    })
    async getAllTestCases(@Req() req: any): Promise<any> {
        const jwtPayload = req.user as JwtPayload;
        const response = await this.testCaseService.getAllTestCases(jwtPayload);
        return response;
    }

    @Get("summary")
    @ApiOperation({
        summary: 'Get test case summary',
        description: 'Retrieves a summary of test cases including counts by status'
    })
    @ApiResponse({
        status: 200,
        description: 'Successfully retrieved test case summary',
        schema: {
            example: {
                totalTestCases: 0,
                inProgressTestCases: 0,
                passedTestCases: 0,
                failedTestCases: 0
            }
        }
    })
    async getTestCaseSummary(@Req() req: any): Promise<any> {
        const jwtPayload = req.user as JwtPayload;
        const summary = await this.testCaseService.getTestCaseSummary(jwtPayload);
        return summary;
    }

    @Get("status/:testCaseId")
    @ApiOperation({
        summary: 'Get test case status',
        description: 'Retrieves the current status of a specific test case'
    })
    @ApiParam({
        name: 'testCaseId',
        description: 'ID of the test case to retrieve status for',
        example: '507f1f77bcf86cd799439011'
    })
    @ApiResponse({
        status: 200,
        description: 'Successfully retrieved test case status',
        schema: {
            example: {
                testCaseId: '507f1f77bcf86cd799439011',
                status: 'ACTIVE'
            }
        }
    })
    @ApiResponse({ status: 404, description: 'Test case not found' })
    async getTestCaseStatus(@Param('testCaseId') testCaseId: string, @Req() req: any): Promise<any> {
        const jwtPayload = req.user as JwtPayload;
        const status = await this.testCaseService.getTestCaseStatus(testCaseId, jwtPayload);
        if (status) {
            return {
                testCaseId,
                status: status.status
            };
        } else {
            throw new NotFoundException({
                success: false,
                message: 'Test case not found for id ' + testCaseId
            });
        }
    }

    @Post("create")
    @ApiOperation({
        summary: 'Create a new test case',
        description: 'Creates a new test case with specified actions'
    })
    @ApiBody({ type: CreateTestCaseDto })
    @ApiResponse({
        status: 201,
        description: 'Test case created successfully',
        schema: {
            example: {
                success: true,
                message: 'Test case created successfully',
                data: { _id: '507f1f77bcf86cd799439011', testName: 'Login Test' }
            }
        }
    })
    @ApiResponse({ status: 409, description: 'Test case already exists' })
    async createTestCase(@Body() createTestCaseDto: CreateTestCaseDto, @Req() req: any): Promise<any> {
        const testCase: TestCaseSchema = new TestCaseSchema();
        testCase.testName = createTestCaseDto.testName;
        testCase.actions = createTestCaseDto.actions;
        testCase.workflowId = createTestCaseDto.workflowId;
        const jwtPayload = req.user as JwtPayload;
        try {
            return await this.testCaseService.createTestCase(testCase, jwtPayload);
        } catch (error: any) {
            if (error.statusCode && error.statusCode === 409) {
                throw new ConflictException(error.message);
            }
        }
    }

    @Get("executed")
    @ApiOperation({
        summary: 'Get executed test cases',
        description: 'Retrieves all test cases that have been executed'
    })
    @ApiResponse({
        status: 200,
        description: 'Successfully retrieved executed test cases'
    })

    async getExecutedTestCases(@Req() req: any): Promise<any> {
        const jwtPayload = req.user as JwtPayload;
        const response = await this.testCaseService.getExecutedTestCases(jwtPayload);
        if (!response || response.length === 0) {
            return [];
        }
        return response;
    }

    @Get(":testId")
    @ApiOperation({
        summary: 'Get test case by ID',
        description: 'Retrieves a specific test case by its ID'
    })
    @ApiParam({
        name: 'testId',
        description: 'Test case ID',
        example: '507f1f77bcf86cd799439011'
    })
    @ApiResponse({
        status: 200,
        description: 'Successfully retrieved test case'
    })
    @ApiResponse({ status: 404, description: 'Test case not found' })
    async getTestCaseById(@Param("testId") testId: string, @Req() req: any): Promise<any> {
        const jwtPayload = req.user as JwtPayload;
        const response = await this.testCaseService.getTestCaseById(testId, jwtPayload);
        return response;
    }

    @Post(":testId/execute")
    @HttpCode(200)
    @ApiOperation({
        summary: 'Execute test case',
        description: 'Executes a test case with Playwright automation. Supports headless mode and custom timeout.'
    })
    @ApiParam({
        name: 'testId',
        description: 'Test case ID to execute',
        example: '507f1f77bcf86cd799439011'
    })
    @ApiBody({
        required: false,
        description: 'Optional execution configuration',
        schema: {
            example: {
                headless: true,
                timeout: 30000,
                viewport: { width: 1920, height: 1080 }
            }
        }
    })
    @ApiResponse({
        status: 200,
        description: 'Test execution started successfully',
        schema: {
            example: {
                success: true,
                message: 'Test case execution initiated'
            }
        }
    })
    @ApiResponse({ status: 404, description: 'Test case not found' })
    @ApiResponse({
        status: 400,
        description: 'Test case cannot be executed (inactive, editing, or in progress)'
    })
    async executeTestCase(@Param('testId') testId: string, @Req() req: any, @Body() executionOptions?: any): Promise<any> {
        try {
            console.log(`🚀 Controller: Executing test case ${testId}`);
            const jwtPayload = req.user as JwtPayload;
            const testCase = await this.testCaseService.getTestCaseById(testId, jwtPayload);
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
            this.testCaseService.executeTestCase(testCaseForExecution, jwtPayload);

            return {
                success: true,
                message: 'Test case execution initiated'
            };

        } catch (error: any) {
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
    @ApiOperation({
        summary: 'Abort test case execution',
        description: 'Aborts an ongoing test case execution'
    })
    @ApiParam({
        name: 'testId',
        description: 'Test case ID to abort',
        example: '507f1f77bcf86cd799439011'
    })
    @ApiResponse({
        status: 200,
        description: 'Test execution aborted successfully',
        schema: {
            example: {
                success: true,
                message: 'Test case execution aborted successfully'
            }
        }
    })
    @ApiResponse({ status: 404, description: 'Test case not found' })
    async abortTestCaseExecution(@Param('testId') testId: string, @Req() req: any): Promise<any> {
        try {
            console.log(`🚀 Controller: Aborting execution for test case ${testId}`)
            const jwtPayload = req.user as JwtPayload;
            const result = await this.testCaseService.abortTestCaseExecution(testId, jwtPayload);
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
        } catch (error: any) {
            console.error('❌ Controller: Abort execution error:', error);
            return {
                success: false,
                message: error.message,
                error: process.env.NODE_ENV === 'development' ? error.stack : undefined
            };
        }
    }

    @Put(":testId")
    @ApiOperation({
        summary: 'Update test case',
        description: 'Updates an existing test case'
    })
    @ApiParam({
        name: 'testId',
        description: 'Test case ID to update',
        example: '507f1f77bcf86cd799439011'
    })
    @ApiBody({ type: UpdateTestCaseDto })
    @ApiResponse({
        status: 200,
        description: 'Test case updated successfully',
        schema: {
            example: {
                success: true,
                message: 'Test case updated successfully',
                data: {}
            }
        }
    })
    @ApiResponse({ status: 404, description: 'Test case not found' })
    async updateTestCase(@Param("testId") testId: string, @Body() updateData: UpdateTestCaseDto, @Req() req: any): Promise<any> {
        const jwtPayload = req.user as JwtPayload;
        const response = await this.testCaseService.updateTestCase(testId, updateData, jwtPayload);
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
    @ApiOperation({
        summary: 'Get test case action steps',
        description: 'Retrieves detailed action steps for a test case'
    })
    @ApiParam({
        name: 'testId',
        description: 'Test case ID',
        example: '507f1f77bcf86cd799439011'
    })
    @ApiResponse({
        status: 200,
        description: 'Successfully retrieved action steps'
    })
    async getTestCaseActionsSteps(@Param("testId") testId: string, @Req() req: any): Promise<TestActionDocument[]> {
        const jwtPayload = req.user as JwtPayload;
        const response = await this.testCaseService.getTestCaseActionsSteps(testId, jwtPayload);
        return response;
    }

    @Post('check-usage/:actionId')
    @ApiOperation({
        summary: 'Check action usage',
        description: 'Checks if a test action is being used in test cases'
    })
    @ApiParam({
        name: 'actionId',
        description: 'Test action ID',
        example: '507f1f77bcf86cd799439011'
    })
    @ApiResponse({ status: 200, description: 'Usage check completed' })
    async checkActionUsage(@Param('actionId') actionId: string) {
        const usageList = await this.testCaseService.checkActionUsage(actionId);
        return {
            success: true,
            message: 'Usage check completed',
            data: usageList
        };
    }

    @Post("clone")
    @ApiOperation({
        summary: 'Clone test case',
        description: 'Creates a copy of an existing test case with a new name'
    })
    @ApiBody({
        schema: {
            example: {
                id: '507f1f77bcf86cd799439011',
                testCaseName: 'Login Test - Copy',
                workflowId: 'wf-123'
            }
        }
    })
    @ApiResponse({
        status: 201,
        description: 'Test case cloned successfully',
        schema: {
            example: {
                success: true,
                message: 'Test case cloned successfully',
                data: { _id: '507f1f77bcf86cd799439012' }
            }
        }
    })
    @ApiResponse({ status: 404, description: 'Source test case not found' })
    @ApiResponse({ status: 409, description: 'Test case with new name already exists' })
    async cloneTestCase(@Body() cloneData: { id: string; testCaseName: string; workflowId?: string }, @Req() req: any): Promise<any> {
        try {
            const jwtPayload: JwtPayload = req.user as JwtPayload
            const result = await this.testCaseService.cloneTestCase(cloneData.id, cloneData.testCaseName, jwtPayload, cloneData.workflowId);
            return {
                success: true,
                message: 'Test case cloned successfully',
                data: result
            };
        } catch (error: any) {
            if (error.statusCode === 404) {
                throw new NotFoundException(error.message);
            }
            if (error.statusCode === 409) {
                throw new ConflictException(error.message);
            }
            throw error;
        }
    }


    @Post("delete")
    @ApiOperation({
        summary: 'Delete test case',
        description: 'Deletes a test case by marking it as inactive or removing it'
    })
    @ApiBody({
        schema: {
            example: {
                id: '507f1f77bcf86cd799439011'
            }
        }
    })
    @ApiResponse({
        status: 200,
        description: 'Test case deleted successfully',
        schema: {
            example: {
                success: true,
                message: 'Test case deleted successfully'
            }
        }
    })
    @ApiResponse({ status: 404, description: 'Test case not found' })
    async deleteTestCase(@Body() deleteData: { id: string }, @Req() req: any): Promise<any> {
        try {
            const jwtPayload: JwtPayload = req.user as JwtPayload
            await this.testCaseService.deleteTestCase(deleteData.id, jwtPayload);

            return {
                success: true,
                message: 'Test case deleted successfully'
            };
        } catch (error: any) {
            if (error.statusCode === 404) {
                throw new NotFoundException(error.message);
            }
            throw error;
        }
    }

    // @Post("check-usage/:testCaseId")
    // @ApiOperation({
    //     summary: 'Check test case usage',
    //     description: 'Checks if a test case is being used in test suites or other dependencies'
    // })
    // @ApiParam({
    //     name: 'testCaseId',
    //     description: 'Test case ID to check',
    //     example: '507f1f77bcf86cd799439011'
    // })
    // @ApiResponse({
    //     status: 200,
    //     description: 'Usage check completed',
    //     schema: {
    //         example: {
    //             success: true,
    //             message: 'Usage check completed',
    //             data: []
    //         }
    //     }
    // })

    // async checkTestCaseUsage(@Param('testCaseId') testCaseId: string): Promise<any> {
    //     const usageList = await this.testCaseService.checkTestCaseUsage(testCaseId);
    //     return {
    //         success: true,
    //         message: 'Usage check completed',
    //         data: usageList
    //     };
    // }
}
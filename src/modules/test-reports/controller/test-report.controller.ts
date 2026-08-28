import { Controller, Get, Param, Query, Req } from "@nestjs/common";
import { ApiTags, ApiOperation, ApiResponse, ApiParam, ApiQuery } from "@nestjs/swagger";
import { TestReportService } from "../service/test-report.service";
import { TestExecutionLogService } from "../service/test-execution-log.service";
import { JwtPayload } from "src/auth/jwt-payload.interface";
import { TestCaseService } from "src/modules/test-case/service/test-case.service";

@ApiTags('test-reports')
@Controller('test-reports')
export class TestReportController { 
    constructor(
        private readonly testReportService: TestReportService,
        private readonly testExecutionLogService: TestExecutionLogService,
        private readonly testCaseService: TestCaseService,
    ) {}

    @Get('execution-trend')
    @ApiOperation({ summary: 'Get execution trend', description: 'Daily passed/failed counts over the last N days, based on actual execution history' })
    @ApiQuery({ name: 'days', required: false, description: 'Number of trailing days to include (default 7)', example: 7 })
    @ApiResponse({ status: 200, description: 'Execution trend retrieved successfully' })
    async getExecutionTrend(@Req() req: any, @Query('days') days?: string) {
        const jwtPayload = req.user as JwtPayload;
        return this.testExecutionLogService.getExecutionTrend(jwtPayload, days ? parseInt(days, 10) : 7);
    }

    @Get('execution-history/:testCaseId')
    @ApiOperation({ summary: 'Get execution history', description: 'Retrieves execution history for a specific test case' })
    @ApiParam({ name: 'testCaseId', description: 'Test case ID', example: '507f1f77bcf86cd799439011' })
    @ApiResponse({ status: 200, description: 'Execution history retrieved successfully' })
    @ApiResponse({ status: 404, description: 'Test case not found' })
    async getExecutionHistoryByTestCaseId(@Param('testCaseId') testCaseId: string, @Req() req:any) {
        const jwtPayload = req.user as JwtPayload;
        const testCase = await this.testCaseService.getTestCaseById(testCaseId, jwtPayload);
        if (!testCase) {
            return {
                success: false,
                message: `Test case with id "${testCaseId}" not found`,
                statusCode: 404
            };
        }
        return await this.testExecutionLogService.getExeuctionHistoryByTestCaseId(testCaseId);
    }

    @Get('error-details/:executionId')
    @ApiOperation({ summary: 'Get error details', description: 'Retrieves detailed error information for a specific execution' })
    @ApiParam({ name: 'executionId', description: 'Execution ID', example: 'exec-507f1f77bcf86cd799439011-1234567890' })
    @ApiResponse({ status: 200, description: 'Error details retrieved successfully' })
    @ApiResponse({ status: 404, description: 'Execution not found' })
    async getErrorDetailsByExecutionId(@Param('executionId') executionId: string) {
        const log = await this.testExecutionLogService.getLogById(executionId);
        return log?.errorDetails || null;
    }
}
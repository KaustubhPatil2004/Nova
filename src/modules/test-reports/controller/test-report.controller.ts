import { Controller, Get, Param } from "@nestjs/common";
import { ApiTags, ApiOperation, ApiResponse, ApiParam } from "@nestjs/swagger";
import { TestReportService } from "../service/test-report.service";
import { TestExecutionLogService } from "../service/test-execution-log.service";

@ApiTags('test-reports')
@Controller('test-reports')
export class TestReportController { 
    constructor(
        private readonly testReportService: TestReportService,
        private readonly testExecutionLogService: TestExecutionLogService
    ) {}

    @Get('execution-history/:testCaseId')
    @ApiOperation({ summary: 'Get execution history', description: 'Retrieves execution history for a specific test case' })
    @ApiParam({ name: 'testCaseId', description: 'Test case ID', example: '507f1f77bcf86cd799439011' })
    @ApiResponse({ status: 200, description: 'Execution history retrieved successfully' })
    @ApiResponse({ status: 404, description: 'Test case not found' })
    async getExecutionHistoryByTestCaseId(@Param('testCaseId') testCaseId: string) {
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
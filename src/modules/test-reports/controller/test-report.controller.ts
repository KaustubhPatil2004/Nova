import { Controller, Get, Param } from "@nestjs/common";
import { TestReportService } from "../service/test-report.service";
import { TestExecutionLogService } from "../service/test-execution-log.service";

@Controller('test-reports')
export class TestReportController { 
    constructor(
        private readonly testReportService: TestReportService,
        private readonly testExecutionLogService: TestExecutionLogService
    ) {}

    @Get('execution-history/:testCaseId')
    async getExecutionHistoryByTestCaseId(@Param('testCaseId') testCaseId: string) {
        return await this.testExecutionLogService.getExeuctionHistoryByTestCaseId(testCaseId);
    }

    @Get('error-details/:executionId')
    async getErrorDetailsByExecutionId(@Param('executionId') executionId: string) {
        const log = await this.testExecutionLogService.getLogById(executionId);
        return log?.errorDetails || null;
    }
}
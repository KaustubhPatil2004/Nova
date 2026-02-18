import { InjectModel } from "@nestjs/mongoose";
import { Model } from "mongoose";
import { TestExecutionLog, TestExecutionLogDocument, TestExecutionLogSchema } from "../schema/test-execution-log.schema";
import { Injectable } from "@nestjs/common";
import { TestExecutionHistoryDto } from "../dtos/test-execution-history.dto";
import { JwtPayload } from "src/auth/jwt-payload.interface";

@Injectable()
export class TestExecutionLogService {
    constructor(
        @InjectModel('TestExecutionLog') private testExecutionLogModel: Model<TestExecutionLogDocument>
    ) { }

    async createLog(logData: TestExecutionLog): Promise<TestExecutionLog> {
        const newLog = new this.testExecutionLogModel(logData);
        return await newLog.save();
    }

    async getExeuctionHistoryByTestCaseId(testCaseId: string): Promise<TestExecutionHistoryDto[]> {
        const logs = await this.testExecutionLogModel
            .find({ testCaseId })
            .select('testName status executionStartedAt executionCompletedAt executedBy browser trigger executionId') // Only required fields
            .sort({ executionStartedAt: -1 }) // Latest first
            .lean();

        return logs.map(log => ({
            id: log._id.toString(),
            testName:log.testName,
            status: log.status,
            executionStartedAt: log.executionStartedAt.toString(),
            executionCompletedAt: log.executionCompletedAt.toString(),
            executedBy: log.executedBy,
            browser: log.browser,
            trigger: log.trigger,
            executionId: log.executionId,
        }));
    }

    async getLogById(executionId: string): Promise<TestExecutionLog | null> {
        return await this.testExecutionLogModel.findById(executionId).exec();
    }
}
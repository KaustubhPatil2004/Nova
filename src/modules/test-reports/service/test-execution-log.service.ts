import { InjectModel } from "@nestjs/mongoose";
import { Model } from "mongoose";
import { TestExecutionLog, TestExecutionLogDocument, TestExecutionLogSchema } from "../schema/test-execution-log.schema";
import { Injectable } from "@nestjs/common";
import { TestExecutionHistoryDto } from "../dtos/test-execution-history.dto";
import { JwtPayload } from "src/auth/jwt-payload.interface";
import { AccessControlService } from "src/common/test-executor/service/access-control.service";

export interface ExecutionTrendDayDto {
    day: string;
    passed: number;
    failed: number;
}

@Injectable()
export class TestExecutionLogService {
    constructor(
        @InjectModel('TestExecutionLog') private testExecutionLogModel: Model<TestExecutionLogDocument>,
        private readonly accessControlService: AccessControlService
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

    async getExecutionTrend(jwtPayload: JwtPayload, days = 7): Promise<ExecutionTrendDayDto[]> {
        const since = new Date();
        since.setHours(0, 0, 0, 0);
        since.setDate(since.getDate() - (days - 1));

        const teamFilter = this.accessControlService.getTeamFilter(jwtPayload, 'testCase.team');

        const rows = await this.testExecutionLogModel.aggregate([
            { $match: { executionStartedAt: { $gte: since } } },
            {
                $lookup: {
                    from: 'TestCase',
                    let: { tcId: { $convert: { input: '$testCaseId', to: 'objectId', onError: null, onNull: null } } },
                    pipeline: [{ $match: { $expr: { $eq: ['$_id', '$$tcId'] } } }],
                    as: 'testCase'
                }
            },
            { $unwind: '$testCase' },
            { $match: teamFilter },
            {
                $group: {
                    _id: { $dateToString: { format: '%Y-%m-%d', date: '$executionStartedAt' } },
                    passed: { $sum: { $cond: [{ $eq: [{ $toUpper: '$status' }, 'PASSED'] }, 1, 0] } },
                    failed: { $sum: { $cond: [{ $eq: [{ $toUpper: '$status' }, 'FAILED'] }, 1, 0] } },
                }
            }
        ]);

        const byDay = new Map(rows.map(r => [r._id as string, r]));
        return Array.from({ length: days }, (_, i) => {
            const d = new Date(since);
            d.setDate(d.getDate() + i);
            const key = d.toISOString().slice(0, 10);
            const row = byDay.get(key);
            return { day: key, passed: row?.passed ?? 0, failed: row?.failed ?? 0 };
        });
    }
}
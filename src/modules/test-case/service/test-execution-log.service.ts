import { InjectModel } from "@nestjs/mongoose";
import { Model } from "mongoose";
import { TestExecutionLog, TestExecutionLogDocument, TestExecutionLogSchema } from "../schema/test-execution-log.schema";
import { Injectable } from "@nestjs/common";

@Injectable()
export class TestExecutionLogService {
    constructor(
        @InjectModel('TestExecutionLog') private testExecutionLogModel: Model<TestExecutionLogDocument>
    ) {}

    async createLog(logData: TestExecutionLog): Promise<TestExecutionLog> {
        const newLog = new this.testExecutionLogModel(logData);
        return await newLog.save();
    }
}
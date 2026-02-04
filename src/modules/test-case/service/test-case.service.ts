import { Injectable } from "@nestjs/common";
import { InjectModel } from "@nestjs/mongoose";
import { Model } from "mongoose";
import { TestCaseDocument, TestCaseSchema } from "../schema/test-case.schema";
import { TestActionDocument } from "src/modules/test-actions/schema/test-actions.schema";
import { TestExecutorService } from "src/common/test-executor/service/test-executor.service";
import { TestExecutionLogService } from "../../test-reports/service/test-execution-log.service";
import { UpdateTestCaseDto } from "../dtos/update-test-case.dto";
import { ExecutedTestCaseDto } from "../dtos/executed-test-case.dto";
import { TestActionsService } from "src/modules/test-actions/services/test-actions.service";


@Injectable()
export class TestCaseService {
    constructor(
        @InjectModel(TestCaseSchema.name) private testCaseModel: Model<TestCaseDocument>,
        private readonly testExecutorService: TestExecutorService,
        private readonly testExecutionLogService: TestExecutionLogService,
        private readonly testActionsService: TestActionsService
    ) { }

    async createTestCase(testCaseData: TestCaseSchema): Promise<{ id: String }> {
        const existingTestCase = await this.testCaseModel.findOne({ testName: testCaseData.testName });
        if (existingTestCase) {
            throw {
                success: false,
                message: `Test case with name "${existingTestCase.testName}" already exists`,
                error: 'Conflict',
                statusCode: 409
            };
        }
        testCaseData.testId = `TC-${testCaseData.testName?.replace(/\s+/g, '-').toUpperCase()}-${Date.now()}`;
        testCaseData.status = "ACTIVE";
        testCaseData.createdBy = "tanmay";
        testCaseData.modifiedBy = "tanmay";
        const newTestCase = new this.testCaseModel(testCaseData);
        const response = await newTestCase.save();
        return { id: `${response._id}` };
    }

    async getTestCaseById(id: string): Promise<TestCaseDocument | null> {
        return await this.testCaseModel.findById(id).exec();
    }

    async getAllTestCases(): Promise<TestCaseDocument[]> {
        return await this.testCaseModel.find().exec();
    }
    async updateTestCaseById(testCaseId: string, updateData: Partial<TestCaseSchema>): Promise<TestCaseDocument | null> {
        return await this.testCaseModel.findOneAndUpdate(
            { _id: testCaseId },
            updateData,
            { new: true }
        ).exec();
    }

    async executeTestCase(testCaseForExecution: any): Promise<void> {
        console.log(`🚀 Service: Initiating execution for test case: ${testCaseForExecution.testId}`);
        await this.updateTestCaseById(testCaseForExecution.testId, { status: 'IN_PROGRESS' });
        const response = await this.testExecutorService.executeTestCase(testCaseForExecution);
        console.log(`🚀 Service: Execution completed for test case: ${testCaseForExecution.testId} with status: ${response.status}`);
        await this.testExecutionLogService.createLog(response);
        console.log(`🚀 Service: Log created for test case: ${testCaseForExecution.testId}`);
        await this.updateTestCaseById(testCaseForExecution.testId, { status: 'ACTIVE', lastRunAt: new Date(), lastRunStatus: response.status });
        console.log(`🚀 Service: Test case updated post execution: ${testCaseForExecution.testId}`);
        this.testExecutorService.deleteTestCaseExecutionRecord(testCaseForExecution.testId);
    }

    async abortTestCaseExecution(testCaseId: string): Promise<boolean> {
        const result = await this.testExecutorService.abortTestCaseExecution(testCaseId);
        await this.updateTestCaseById(testCaseId, { status: 'ACTIVE' });
        return result;
    }

    async updateTestCase(testId: string, updateData: UpdateTestCaseDto): Promise<TestCaseDocument | null> {
        const updateFields: Partial<TestCaseSchema> = {
            testName: updateData.testName,
            actions: updateData.actions,
            modifiedBy: "tanmay",
            modifiedAt: new Date()
        };
        return await this.testCaseModel.findOneAndUpdate(
            { _id: testId },
            updateFields,
            { new: true }
        ).exec();
    }

    async getExecutedTestCases(): Promise<ExecutedTestCaseDto[]> {
        const data = await this.testCaseModel.find({ lastRunAt: { $exists: true } }).sort({ lastRunAt: -1 }).exec();
        const executedTestCases = data.map(testCase => ({
            testId: testCase._id.toString(),
            testCaseName: testCase.testName || "",
            lastExecutionDate: testCase.lastRunAt ? testCase.lastRunAt.toISOString() : "",
            lastExecutionStatus: testCase.lastRunStatus || ""
        }));
        return executedTestCases;
    }

    async getTestCaseActionsSteps(testId: string): Promise<TestActionDocument[]> {
        const testCase = await this.testCaseModel.findById(testId).exec();
        if (!testCase) {
            throw new Error(`Test case with ID ${testId} not found`);
        }
        const actionSteps: TestActionDocument[] = [];
        for (const action of testCase.actions) {
            const stepsEntry: TestActionDocument = await this.testActionsService.getTestActionById(action.actionId) || {} as TestActionDocument;
            actionSteps.push(stepsEntry);
        }
        return actionSteps;
    }

    async checkActionUsage(actionId: string): Promise<any[]> {
        // TODO: Implement when TestCaseModule is available
        // For now, return empty array (action not used)
        const testCases = await this.testCaseModel.find({
        'actions.actionId': actionId
    }).select('_id testName').exec();

    return testCases.map(tc => ({
        id: tc._id.toString(),
        name: tc.testName
    }));    
}
    
}

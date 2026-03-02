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
import { JwtPayload } from "src/auth/jwt-payload.interface";
import { AccessControlService } from "src/common/test-executor/service/access-control.service";


@Injectable()
export class TestCaseService {
    constructor(
        @InjectModel(TestCaseSchema.name) private testCaseModel: Model<TestCaseDocument>,
        private readonly testExecutorService: TestExecutorService,
        private readonly testExecutionLogService: TestExecutionLogService,
        private readonly testActionsService: TestActionsService,
        private readonly accessControlService: AccessControlService
    ) { }

    async createTestCase(testCaseData: TestCaseSchema, jwtPayload: JwtPayload): Promise<{ id: String }> {
        const teamFilter = this.accessControlService.getTeamFilter(jwtPayload);
        const existingTestCase = await this.testCaseModel.findOne({
            testName: testCaseData.testName,
            ...teamFilter
        });
        if (existingTestCase) {
            throw {
                success: false,
                message: `Test case with name "${existingTestCase.testName}" already exists`,
                error: 'Conflict',
                statusCode: 409
            };
        }
        const { team, squad } = this.accessControlService.getActiveTeamSquad(jwtPayload);
        testCaseData.testId = `TC-${testCaseData.testName?.replace(/\s+/g, '-').toUpperCase()}-${Date.now()}`;
        testCaseData.status = "ACTIVE";
        testCaseData.createdBy = jwtPayload.email;
        testCaseData.modifiedBy = jwtPayload.email;
        testCaseData.team = team;
        testCaseData.squad = squad;
        const newTestCase = new this.testCaseModel(testCaseData);
        const response = await newTestCase.save();
        return { id: `${response._id}` };
    }

    async getTestCaseById(id: string, jwtPayload: JwtPayload): Promise<TestCaseDocument | null> {
        const testCase = await this.testCaseModel.findById(id).exec();
        if (testCase && this.accessControlService.hasTeamAccess(jwtPayload, testCase.team)) {
            return testCase;
        }
        return null;
    }

    async getAllTestCases(jwtPayload: JwtPayload): Promise<TestCaseDocument[]> {
        const teamFilter = this.accessControlService.getTeamFilter(jwtPayload);
        return await this.testCaseModel.find(teamFilter).exec();
    }

    async updateTestCaseById(testCaseId: string, updateData: Partial<TestCaseSchema>, jwtPayload: JwtPayload): Promise<TestCaseDocument | null> {
        const teamFilter = this.accessControlService.getTeamFilter(jwtPayload);
        return await this.testCaseModel.findOneAndUpdate(
            { _id: testCaseId, ...teamFilter },
            updateData,
            { new: true }
        ).exec();
    }

    async executeTestCase(testCaseForExecution: any, jwtPayload: JwtPayload): Promise<{ status: string }> {
        console.log(`🚀 Service: Initiating execution for test case: ${testCaseForExecution.testId}`);
        await this.updateTestCaseById(testCaseForExecution.testId, { status: 'IN_PROGRESS' }, jwtPayload);
        const response = await this.testExecutorService.executeTestCase(testCaseForExecution, jwtPayload);
        console.log(`🚀 Service: Execution completed for test case: ${testCaseForExecution.testId} with status: ${response.status}`);
        await this.testExecutionLogService.createLog(response);
        console.log(`🚀 Service: Log created for test case: ${testCaseForExecution.testId}`);
        await this.updateTestCaseById(testCaseForExecution.testId, { status: 'ACTIVE', lastRunAt: new Date(), lastRunStatus: response.status }, jwtPayload);
        console.log(`🚀 Service: Test case updated post execution: ${testCaseForExecution.testId}`);
        this.testExecutorService.deleteTestCaseExecutionRecord(testCaseForExecution.testId);
        return { status: response.status };
    }

    async abortTestCaseExecution(testCaseId: string, jwtPayload: JwtPayload): Promise<boolean> {
        if (await this.getTestCaseById(testCaseId, jwtPayload) == null) {
            throw {
                success: false,
                message: `Test case with ID "${testCaseId}" not found`,
                error: 'Not Found',
                statusCode: 404
            };
        }

        const result = await this.testExecutorService.abortTestCaseExecution(testCaseId);
        await this.updateTestCaseById(testCaseId, { status: 'ACTIVE' }, jwtPayload);
        return result;
    }

    async updateTestCase(testId: string, updateData: UpdateTestCaseDto, jwtPayload: JwtPayload): Promise<TestCaseDocument | null> {
        const actionIds = updateData.actions.map(action => action.actionId);
        for (const actionId of actionIds) {
            const action = await this.testActionsService.getTestActionById(actionId, jwtPayload);
            if (!action) {
                throw {
                    success: false,
                    message: `Action with ID "${actionId}" not found`,
                    error: 'Not Found',
                    statusCode: 404
                };
            }
        }
        const updateFields: Partial<TestCaseSchema> = {
            testName: updateData.testName,
            actions: updateData.actions,
            modifiedBy: jwtPayload.email,
            modifiedAt: new Date()
        };
        const teamFilter = this.accessControlService.getTeamFilter(jwtPayload);
        return await this.testCaseModel.findOneAndUpdate(
            { _id: testId, ...teamFilter },
            updateFields,
            { new: true }
        ).exec();
    }

    async getExecutedTestCases(jwtPayload: JwtPayload): Promise<ExecutedTestCaseDto[]> {
        const teamFilter = this.accessControlService.getTeamFilter(jwtPayload);
        const data = await this.testCaseModel.find({
            lastRunAt: { $exists: true },
            ...teamFilter
        }).sort({ lastRunAt: -1 }).exec();
        const executedTestCases = data.map(testCase => ({
            testId: (testCase._id as any).toString(),
            testCaseName: testCase.testName || "",
            lastExecutionDate: testCase.lastRunAt ? testCase.lastRunAt.toISOString() : "",
            lastExecutionStatus: testCase.lastRunStatus || ""
        }));
        return executedTestCases;
    }

    async getTestCaseActionsSteps(testId: string, jwtPayload: JwtPayload): Promise<TestActionDocument[]> {
        const testCase = await this.testCaseModel.findById(testId).exec();
        if (!testCase || !this.accessControlService.hasTeamAccess(jwtPayload, testCase.team)) {
            throw new Error(`Test case with ID ${testId} not found`);
        }
        const actionSteps: TestActionDocument[] = [];
        for (const action of testCase.actions) {
            const stepsEntry: TestActionDocument = await this.testActionsService.getTestActionById(action.actionId, jwtPayload) || {} as TestActionDocument;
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
            id: (tc._id as any).toString(),
            name: tc.testName
        }));
    }
    async getTestCaseSummary(jwtPayload: JwtPayload) {
        const teamFilter = this.accessControlService.getTeamFilter(jwtPayload);

        const result = await this.testCaseModel.aggregate([
            { $match: teamFilter },

            {
                $group: {
                    _id: {
                        team: "$team",
                        squad: "$squad"
                    },

                    totalTestCases: { $sum: 1 },

                    inProgressTestCases: {
                        $sum: {
                            $cond: [{ $eq: ["$status", "IN_PROGRESS"] }, 1, 0]
                        }
                    },

                    passedTestCases: {
                        $sum: {
                            $cond: [{ $eq: ["$lastRunStatus", "PASSED"] }, 1, 0]
                        }
                    },

                    failedTestCases: {
                        $sum: {
                            $cond: [{ $eq: ["$lastRunStatus", "FAILED"] }, 1, 0]
                        }
                    }
                }
            },

            {
                $project: {
                    _id: 0,
                    team: "$_id.team",
                    squad: "$_id.squad",
                    totalTestCases: 1,
                    inProgressTestCases: 1,
                    passedTestCases: 1,
                    failedTestCases: 1
                }
            },

            { $sort: { team: 1, squad: 1 } }
        ]);

        // const summary = result[0];
        return result;
    }

    async getTestCaseStatus(testCaseId: string, jwtPayload: JwtPayload): Promise<{ status: string }> {
        const testCase = await this.getTestCaseById(testCaseId, jwtPayload);
        return { status: testCase?.status || 'UNKNOWN' };
    }

    async cloneTestCase(sourceId: string, newTestName: string, jwtPayload: JwtPayload): Promise<{ _id: string }> {
        const sourceTestCase = await this.getTestCaseById(sourceId, jwtPayload);

        if (!sourceTestCase) {
            throw {
                success: false,
                message: `Test case with id "${sourceId}" not found`,
                error: 'Not Found',
                statusCode: 404
            };
        }

        const existingTestCase = await this.testCaseModel.findOne({ testName: newTestName, $or: [{ team: jwtPayload.activeTeam }, { team: { $exists: false } }] });
        if (existingTestCase) {
            throw {
                success: false,
                message: `Test case with name "${newTestName}" already exists`,
                error: 'Conflict',
                statusCode: 409
            };
        }

        const clonedTestCase: any = sourceTestCase.toObject();
        delete clonedTestCase._id;
        delete clonedTestCase.__v;
        delete clonedTestCase.createdAt;
        delete clonedTestCase.modifiedAt;
        delete clonedTestCase.lastRunAt;
        delete clonedTestCase.lastRunStatus;

        const effectiveName = newTestName?.trim() || `${sourceTestCase.testName} - Copy`;
        clonedTestCase.testName = effectiveName;
        clonedTestCase.testId = `TC-${effectiveName.replace(/\s+/g, '-').toUpperCase()}-${Date.now()}`;
        clonedTestCase.status = 'ACTIVE';
        clonedTestCase.createdBy = jwtPayload.email;
        clonedTestCase.modifiedBy = jwtPayload.email;
        clonedTestCase.squad = jwtPayload.activeSquad;

        const newTestCase = new this.testCaseModel(clonedTestCase);
        const savedTestCase = await newTestCase.save();

        return { _id: (savedTestCase._id as any).toString() };
    }

    async deleteTestCase(testCaseId: string, jwtPayload: JwtPayload): Promise<void> {
        const testCase = await this.getTestCaseById(testCaseId, jwtPayload);

        if (!testCase) {
            throw {
                success: false,
                message: `Test case with id "${testCaseId}" not found`,
                error: 'Not Found',
                statusCode: 404
            };
        }

        await testCase.deleteOne();
    }

    // async checkTestCaseUsage(testCaseId: string): Promise<{ id: string; name: string; type: string }[]> {
    //     const testCase = await this.testCaseModel.findById(testCaseId);

    //     if (!testCase) {
    //         throw {
    //             success: false,
    //             message: `Test case with id "${testCaseId}" not found`,
    //             error: 'Not Found',
    //             statusCode: 404
    //         };
    //     }

    //     const usageList: { id: string; name: string; type: string }[] = [];

    //     // Check in Test Suites
    //     if (this.testSuiteModel) {
    //         const testSuites = await this.testSuiteModel.find({
    //             'testCases.testCaseId': testCaseId,
    //             isActive: true
    //         }).select('_id suiteName').exec();

    //         usageList.push(...testSuites.map(suite => ({
    //             id: suite._id.toString(),
    //             name: suite.suiteName,
    //             type: 'Test Suite'
    //         })));
    //     }

    //     // Check in Test Plans (if you have that module)
    //     // Similar logic for test plans

    //     // Check in Scheduled Executions (if you have that module)
    //     // Similar logic for scheduled executions

    //     return usageList;
    // }
}

import { Injectable } from "@nestjs/common";
import { InjectModel } from "@nestjs/mongoose";
import { Model } from "mongoose";
import { TestCaseDocument, TestCaseSchema } from "../schema/test-case.schema";
import { TestActionDocument } from "src/modules/test-actions/schema/test-actions.schema";
import { CreateTestCaseDto } from "../dtos/create-test-case.dto";


@Injectable()
export class TestCaseService {
    constructor(
        @InjectModel(TestCaseSchema.name) private testCaseModel: Model<TestCaseDocument>
    ) { }

    async createTestCase(testCaseData: TestCaseSchema): Promise<TestCaseSchema> {
        testCaseData.testId = `TC-${testCaseData.testName?.replace(/\s+/g, '-').toUpperCase()}-${Date.now()}`;
        testCaseData.status = "ACTIVE";
        testCaseData.createdBy = "tanmay";
        testCaseData.modifiedBy = "tanmay";
        const newTestCase = new this.testCaseModel(testCaseData);
        return await newTestCase.save();
    }

    async getTestCaseById(id: string): Promise<TestCaseDocument | null> {
        return await this.testCaseModel.findById(id).exec();
    }

    async getAllTestCases(): Promise<TestCaseDocument[]> {
        return await this.testCaseModel.find().exec();
    }
}

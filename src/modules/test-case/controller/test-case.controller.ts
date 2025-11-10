import { Body, Controller, Get, Param, Post } from "@nestjs/common";
import { TestCaseService } from "../service/test-case.service";
import { CreateTestCaseDto } from "../dtos/create-test-case.dto";
import { TestActionDocument } from "src/modules/test-actions/schema/test-actions.schema";
import { TestActionsService } from "src/modules/test-actions/services/test-actions.service";
import { TestCaseSchema } from "../schema/test-case.schema";

@Controller("test-cases")
export class TestCaseController {
    constructor(
        private readonly testCaseService: TestCaseService,
        private readonly testActionService: TestActionsService
    ) { }

    @Post("create")
    async createTestCase(@Body() createTestCaseDto: CreateTestCaseDto): Promise<any> {
        const testCase:TestCaseSchema = new TestCaseSchema();
        testCase.testName = createTestCaseDto.testName;
        testCase.actions = createTestCaseDto.actions;
        console.log("Test Case to be created:", JSON.stringify(testCase));
        console.log("Actions in Test Case:", JSON.stringify(testCase.actions));

            
        return await this.testCaseService.createTestCase(testCase);
    }

    @Get(":testId")
    async getTestCaseById(@Param("testId") testId: string): Promise<any> {
        const response = await this.testCaseService.getTestCaseById(testId);
        return response;
    }
}
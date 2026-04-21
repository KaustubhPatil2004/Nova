import { Module } from "@nestjs/common";
import { MongooseModule } from "@nestjs/mongoose";
import { TestCaseModel, TestCaseSchema } from "./schema/test-case.schema"; 
import { TestCaseController } from "./controller/test-case.controller"; 
import { TestCaseService } from "./service/test-case.service";
import { TestActionsService } from "../test-actions/services/test-actions.service";
import { TestActionSchema } from "../test-actions/schema/test-actions.schema";
import { TestExecutorModule } from "src/common/test-executor/test-executor.module";
import { ContextModule } from "../context/context.module";
import { TestExecutionLogService } from "../test-reports/service/test-execution-log.service";
import { TestExecutionLog, TestExecutionLogSchema } from "../test-reports/schema/test-execution-log.schema";
import { LocatorModule } from "../locators/locator.module";

@Module({
    imports: [
        MongooseModule.forFeature([
            { name: TestCaseSchema.name, schema: TestCaseModel }, 
            { name: TestActionSchema.name, schema: TestActionSchema },
            { name: TestExecutionLog.name, schema: TestExecutionLogSchema}
        ]),
        TestExecutorModule,
        ContextModule,
        LocatorModule
    ],
    controllers: [TestCaseController],
    providers: [TestCaseService, TestActionsService, TestExecutionLogService], 
    exports: [TestCaseService]
})
export class TestCaseModule { }
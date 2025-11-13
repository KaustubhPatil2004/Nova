import { Module } from "@nestjs/common";
import { MongooseModule } from "@nestjs/mongoose";
import { TestCaseModel, TestCaseSchema } from "./schema/test-case.schema"; 
import { TestCaseController } from "./controller/test-case.controller"; 
import { TestCaseService } from "./service/test-case.service";
import { TestActionsService } from "../test-actions/services/test-actions.service";
import { TestActionSchema } from "../test-actions/schema/test-actions.schema";
import { TestExecutorModule } from "src/common/test-executor/test-executor.module";
import { ContextModule } from "../context/context.module";

@Module({
    imports: [
        MongooseModule.forFeature([
            { name: TestCaseSchema.name, schema: TestCaseModel }, 
            { name: TestActionSchema.name, schema: TestActionSchema } 
        ]),
        TestExecutorModule,
        ContextModule
    ],
    controllers: [TestCaseController],
    providers: [TestCaseService, TestActionsService], 
    exports: [TestCaseService]
})
export class TestCaseModule { }
import { Module } from "@nestjs/common";
import { MongooseModule } from "@nestjs/mongoose";
import { TestCaseModel, TestCaseSchema } from "./schema/test-case.schema"; // Import your schema
import { TestCaseController } from "./controller/test-case.controller"; // Import controller
import { TestCaseService } from "./service/test-case.service"; // Import service
import { TestActionsService } from "../test-actions/services/test-actions.service";
import { TestActionSchema } from "../test-actions/schema/test-actions.schema";

@Module({
    imports: [
        MongooseModule.forFeature([
            { name: TestCaseSchema.name, schema: TestCaseModel }, // ✅ Use actual schema
            { name: TestActionSchema.name, schema: TestActionSchema } // ✅ Add TestAction model
        ]),
    ],
    controllers: [TestCaseController], // ✅ Add controllers
    providers: [TestCaseService, TestActionsService], // ✅ Add services
    exports: [TestCaseService] // ✅ Export if needed by other modules
}) // ✅ Remove semicolon, add proper module declaration
export class TestCaseModule { }
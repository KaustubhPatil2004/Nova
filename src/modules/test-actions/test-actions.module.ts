import { Module } from "@nestjs/common";
import { MongooseModule } from "@nestjs/mongoose";
import { TestActionsController } from "./controller/test-actions.controller";
import { TestActionsService } from "./services/test-actions.service";
import { TestAction, TestActionSchema } from "./schema/test-actions.schema";
import { ContextService } from "../context/services/context.service";
import { ContextModule } from "../context/context.module";

@Module({
    imports: [
        MongooseModule.forFeature([
            { name: TestActionSchema.name, schema: TestAction }
        ]),
        ContextModule
    ],
    controllers: [TestActionsController],
    providers: [TestActionsService],
    exports: [TestActionsService]
})
export class TestActionsModule {}
import { Module } from "@nestjs/common";
import { MongooseModule } from "@nestjs/mongoose";
import { TestActionsController } from "./controller/test-actions.controller";
import { TestActionsService } from "./services/test-actions.service";
import { TestAction, TestActionSchema } from "./schema/test-actions.schema";

@Module({
    imports: [
        MongooseModule.forFeature([
            { name: TestActionSchema.name, schema: TestAction }
        ])
    ],
    controllers: [TestActionsController],
    providers: [TestActionsService],
    exports: [TestActionsService]
})
export class TestActionsModule {}
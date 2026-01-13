import { Module } from "@nestjs/common";
import { FileStorageController } from "./controller/file-storage.controller";
import { FileStorageService } from "./service/file-storage.service";
import { MongooseModule } from "@nestjs/mongoose";
import { FileStorageModel, FileStorageSchema } from "./schema/file-storage.schema";
import { TestActionsModule } from "../test-actions/test-actions.module";

@Module({
    imports: [
        MongooseModule,
        MongooseModule.forFeature([
            { name: FileStorageSchema.name, schema: FileStorageModel }
        ]),
        TestActionsModule
    ],
    controllers: [FileStorageController],
    providers: [FileStorageService],
    exports: [FileStorageService]
})
export class FileStorageModule {}
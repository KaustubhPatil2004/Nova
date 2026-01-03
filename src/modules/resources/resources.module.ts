import { Module } from "@nestjs/common";
import { MongooseModule } from "@nestjs/mongoose";
import { GlobalPropertiesModel, GlobalPropertiesSchema } from "./schema/global-properties.schema";
import { GlobalPropertiesController } from "./controller/global-properties.controller";
import { GlobalPropertiesService } from "./service/global-properties.service";
import { EncryptionService } from "src/common/test-executor/service/encryption.service";

@Module({
    imports: [
        MongooseModule.forFeature([
            { name: GlobalPropertiesModel.name, schema: GlobalPropertiesSchema }
        ])
    ],
    controllers: [GlobalPropertiesController],
    providers: [GlobalPropertiesService, EncryptionService],
    exports: [GlobalPropertiesService]
})
export class ResourcesModule { }
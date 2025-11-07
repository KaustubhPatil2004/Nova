import { Module } from "@nestjs/common";
import { MongooseModule } from "@nestjs/mongoose";
import { ContextSchema, ContextSchemaDefinition } from "./schema/context.schema";
import { ContextService } from "./services/context.service";
import { ContextController } from "./controller/context.controller";

@Module({
    imports:[
        MongooseModule.forFeature([
            {name:ContextSchema.name, schema:ContextSchemaDefinition}
        ])
    ],
    controllers: [ContextController],
    providers: [ContextService],
    exports: [ContextService],
})
export class ContextModule {}
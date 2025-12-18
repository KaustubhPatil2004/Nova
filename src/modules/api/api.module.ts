import { Module } from '@nestjs/common';
import { ApiService } from './services/api.service';
import { ApiController } from './controller/api.controller';
import { MongooseModule } from '@nestjs/mongoose';
import { ApiModel, ApiSchema } from './schema/api.schema';

@Module({
    imports:[
        MongooseModule.forFeature([{ name: ApiModel.name, schema: ApiSchema }])
    ],
    controllers:[ApiController],
    providers:[ApiService],
    exports:[ApiService]
})
export class ApiModule {}

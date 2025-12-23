import { Module, Global } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import * as dotenv from 'dotenv';
import { loadEnv } from 'src/config/env.configuration';
// dotenv.config();
loadEnv();

@Global()
@Module({
  imports: [
    MongooseModule.forRoot(process.env.MONGO_URI || 'mongodb://localhost:27017/mydb'),
  ],
  exports: [MongooseModule],
})
export class MongoModule {}

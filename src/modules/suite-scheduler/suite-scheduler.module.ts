import { Module } from "@nestjs/common";
import { ScheduleLoaderService } from "./service/schedule-loader.service";
import { TestSuiteModule } from "../test-suite/test-suite.module";
import { MongooseModule } from "@nestjs/mongoose";
import { CronLeader, CronLeaderModel } from "./schema/cron-leader.schema";
import { CronUpdateQueue, CronUpdateQueueModel } from "./schema/cron-update-queue.schema";

@Module({
    imports: [
        TestSuiteModule,
        MongooseModule.forFeature([{ name: CronLeader.name, schema: CronLeaderModel }]),
        MongooseModule.forFeature([{ name: CronUpdateQueue.name, schema: CronUpdateQueueModel }]),
    ],
    controllers: [],
    providers: [ScheduleLoaderService],
    exports: [ScheduleLoaderService]
})
export class SuiteSchedulerModule {}
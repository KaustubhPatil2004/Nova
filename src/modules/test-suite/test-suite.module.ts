import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { TestSuite, TestSuiteSchema } from './schema/test-suite.schema';
import { TestSuiteRun, TestSuiteRunSchema } from './schema/test-suite-run.schema';
import { TestSuiteController } from './controller/test-suite.controller';
import { TestSuiteService } from './service/test-suite.service';
import { TestCaseModule } from '../test-case/test-case.module';
import { CommonModule } from 'src/common/common.module';
import { MailModule } from '../mail/mail.module';
import { CronUpdateQueue, CronUpdateQueueModel } from '../suite-scheduler/schema/cron-update-queue.schema';
import { TestReportModule } from '../test-reports/test-report.module';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: TestSuite.name, schema: TestSuiteSchema },
      { name: TestSuiteRun.name, schema: TestSuiteRunSchema },
      { name: CronUpdateQueue.name, schema: CronUpdateQueueModel },
    ]),
    TestCaseModule,
    CommonModule,
    MailModule, 
    TestReportModule,
  ],
  controllers: [TestSuiteController],
  providers: [TestSuiteService],
  exports: [TestSuiteService],
})
export class TestSuiteModule {}
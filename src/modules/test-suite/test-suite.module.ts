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
import { SuiteRunTrigger, SuiteRunTriggerSchema } from './schema/suite-run-trigger.schema';
import { DeltaTestConfig, DeltaTestConfigSchema } from './schema/delta-test-config.schema';
import { DeltaTestService } from './service/delta-test.service';
import { DeltaTestConfigController } from './controller/delta-test-config.controller';
import { EncryptionService } from 'src/common/test-executor/service/encryption.service';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: TestSuite.name, schema: TestSuiteSchema },
      { name: TestSuiteRun.name, schema: TestSuiteRunSchema },
      { name: CronUpdateQueue.name, schema: CronUpdateQueueModel },
      { name: SuiteRunTrigger.name, schema: SuiteRunTriggerSchema },
      { name: DeltaTestConfig.name, schema: DeltaTestConfigSchema },
    ]),
    TestCaseModule,
    CommonModule,
    MailModule,
    TestReportModule,
  ],
  controllers: [TestSuiteController, DeltaTestConfigController],
  providers: [TestSuiteService, DeltaTestService, EncryptionService],
  exports: [TestSuiteService],
})
export class TestSuiteModule {}
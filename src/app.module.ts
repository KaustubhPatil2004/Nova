import { Module } from '@nestjs/common';
import { MongoModule } from './database/mongo/mongo.module';
import { UsersModule } from './modules/users/users.module';
import { IseModule } from './modules/ise/ise.module';
import { HealthcheckModule } from './modules/healthcheck/healthcheck.module';
import { TestActionsModule } from './modules/test-actions/test-actions.module';
import { LocatorModule } from './modules/locators/locator.module';
import { ContextModule } from './modules/context/context.module';
import { TestCaseModule } from './modules/test-case/test-case.module';
import { TestExecutorModule } from './common/test-executor/test-executor.module';
import { TestReportModule } from './modules/test-reports/test-report.module';
import { ApiModule } from './modules/api/api.module';
import { AuthModule } from './auth/auth.module';
import { FileStorageModule } from './modules/file-storage/file-storage.module';
import { ResourcesModule } from './modules/resources/resources.module';
import { CommonModule } from './common/common.module';
import { TestSuiteModule } from './modules/test-suite/test-suite.module';
import { MailModule } from './modules/mail/mail.module';
import { ScheduleModule } from '@nestjs/schedule';
import { SuiteSchedulerModule } from './modules/suite-scheduler/suite-scheduler.module';
import { HelpModule } from './modules/help/help.module';
import { HelpTourModule } from './modules/help-tour/help-tour.module';


@Module({
  imports: [
    ScheduleModule.forRoot(),
    CommonModule,  // Global module for AccessControlService
    AuthModule,
    MongoModule,
    UsersModule,
    HealthcheckModule,
    IseModule,
    TestActionsModule,
    LocatorModule,
    ContextModule,
    TestCaseModule,
    TestExecutorModule,
    TestReportModule,
    ApiModule,
    FileStorageModule,
    ResourcesModule,
    TestSuiteModule,
    MailModule,
    SuiteSchedulerModule,
    HelpModule,
    HelpTourModule,
  ],
})
export class AppModule {}

import { Module } from '@nestjs/common';
import { MongoModule } from './database/mongo/mongo.module';
import { UsersModule } from './modules/users/users.module';
import { IseModule } from './modules/ise/ise.module';
import { HealthcheckModule } from './modules/healthcheck/healthcheck.module';
import { TestActionsModule } from './modules/test-actions/test-actions.module';
import { LocatorModule } from './modules/locators/locator.module';
import { ContextModule } from './modules/context/context.module';
import { TestCaseModule } from './modules/test-case/test-case.module';

@Module({
  imports: [
    MongoModule,
    UsersModule,
    HealthcheckModule,
    IseModule,
    TestActionsModule,
    LocatorModule,
    ContextModule,
    TestCaseModule,
  ],
})
export class AppModule {}

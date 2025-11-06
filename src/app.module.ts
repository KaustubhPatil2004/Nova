import { Module } from '@nestjs/common';
import { PostgresModule } from './database/postgres/postgres.module';
import { MongoModule } from './database/mongo/mongo.module';
import { RedisModule } from './database/redis/redis.module';
import { UsersModule } from './modules/users/users.module';
import { IseModule } from './modules/ise/ise.module';
import { HealthcheckModule } from './modules/healthcheck/healthcheck.module';
import { TestActionsModule } from './modules/test-actions/test-actions.module';

@Module({
  imports: [
    MongoModule,
    UsersModule,
    HealthcheckModule,
    IseModule,
    TestActionsModule,
  ],
})
export class AppModule {}

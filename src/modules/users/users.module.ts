// src/modules/users/users.module.ts
import { Module } from '@nestjs/common';
import { UsersService } from './services/users.service';
import { UsersController } from './controller/users.controller';
import { PostgresModule } from '../../database/postgres/postgres.module';
import { MongoModule } from '../../database/mongo/mongo.module';
import { RedisModule } from '../../database/redis/redis.module';
import { MongooseModule } from '@nestjs/mongoose';
import { TypeOrmModule } from '@nestjs/typeorm';
import { User } from './entities/users.entity';

@Module({
  imports: [
    PostgresModule,                      // Provides POSTGRES_DATA_SOURCE
    MongoModule,                         // Provides Mongoose connection
    RedisModule,                         // Provides REDIS_CLIENT
    TypeOrmModule.forFeature([User])
  ],
  controllers: [UsersController],
  providers: [UsersService],
  exports: [UsersService],
})
export class UsersModule {}

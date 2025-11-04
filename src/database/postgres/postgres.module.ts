import { Module, Global } from '@nestjs/common';
import { PostgresDataSource } from './postgres.providers';

@Global() // makes this module globally available
@Module({
  providers: [
    {
      provide: 'POSTGRES_DATA_SOURCE',
      useValue: PostgresDataSource.initialize(), // initializes connection
    },
  ],
  exports: ['POSTGRES_DATA_SOURCE'],
})
export class PostgresModule {}

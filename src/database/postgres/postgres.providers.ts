import { DataSource } from 'typeorm';
import * as dotenv from 'dotenv';
import { User } from 'src/modules/users/entities/users.entity';
dotenv.config();

export const PostgresDataSource = new DataSource({
  type: 'postgres',
  host: process.env.POSTGRES_HOST,
  port: Number(process.env.POSTGRES_PORT),
  username: process.env.POSTGRES_USER,
  password: process.env.POSTGRES_PASSWORD,
  database: process.env.POSTGRES_DB,
  entities: [User], // Add all entities here
  synchronize: true, // dev only, auto creates tables
});

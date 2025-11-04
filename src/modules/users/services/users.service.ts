// src/modules/users/users.service.ts
import { Injectable, Inject } from '@nestjs/common';
import { DataSource, Repository } from 'typeorm';
import { User } from '../entities/users.entity';
import { CreateUserDto } from '../dtos/create-user.dto';

@Injectable()
export class UsersService {
  private readonly userRepository: Repository<User>;
  constructor(
    @Inject('POSTGRES_DATA_SOURCE') private dataSource: DataSource
  ) {
    this.userRepository = this.dataSource.getRepository(User);
  }

  async createUser(dto: CreateUserDto) {
    // const repo = this.dataSource.getRepository(User);

    // Check cache first
    // const cached = await this.redisClient.get(`user:${dto.email}`);
    // if (cached) return JSON.parse(cached);

    // Postgres
    const user = this.userRepository.create({ email: dto.email, password: dto.password });
    await this.userRepository.save(user);

    // // Mongo - track login count or analytics
    // const mongoUser = new this.mongoUserModel({ email: dto.email, loginCount: 0 });
    // await mongoUser.save();

    // Cache in Redis
    // await this.redisClient.set(`user:${dto.email}`, JSON.stringify(user));

    return user;
  }

  async findUserByEmail(email: string) {
    // const repo = this.dataSource.getRepository(User);
    return this.userRepository.findOneBy({ email });
  }
}

// src/modules/users/users.service.ts
import { Injectable, Inject } from '@nestjs/common';
import { DataSource, Repository } from 'typeorm';
import { User } from '../entities/users.entity';
import { CreateUserDto } from '../dtos/create-user.dto';
import { InjectModel } from '@nestjs/mongoose';
import { UserDocument } from '../schema/users.schema';
import { Model } from 'mongoose';

@Injectable()
export class UsersService {
  private readonly userRepository: Model<UserDocument>;
  constructor(
    @InjectModel(User.name) private userModel: Model<UserDocument>,
  ) {
    this.userRepository = userModel;
  }

  async createUser(dto: CreateUserDto) {
    const user = new this.userRepository({ email: dto.email, password: dto.password });
    await user.save();
    return user;
  }

  async findUserByEmail(email: string) {
    return this.userRepository.findOne({ email });
  }
}

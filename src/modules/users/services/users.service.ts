// src/modules/users/users.service.ts
import { Injectable, Inject, UnauthorizedException } from '@nestjs/common';
import { DataSource, Repository } from 'typeorm';
import { JwtService } from '@nestjs/jwt';
import { CreateUserDto } from '../dtos/create-user.dto';
import { InjectModel } from '@nestjs/mongoose';
import { UserDocument, UserSchema, User } from '../schema/users.schema';
import { Model } from 'mongoose';
import * as argon2 from 'argon2';
import { LoginResponseDto } from '../dtos/login.dto';

@Injectable()
export class UsersService {
  private readonly userRepository: Model<UserDocument>;
  constructor(
    @InjectModel(User.name) private userModel: Model<UserDocument>,
    private jwtService: JwtService,
  ) {
    this.userRepository = userModel;
  }

  async createUser(dto: CreateUserDto) {
    const existingUser = await this.userRepository.findOne({
      email: { $regex: new RegExp(`^${dto.email}$`, 'i') }
    });
    if (existingUser) {
      throw {
        success: false,
        message: 'User with this email already exists',
        error: 'Conflict',
        statusCode: 409
      };
    }
    const hashedPassword = await argon2.hash(dto.password);
    const newUser = new this.userRepository({
      ...dto,
      password: hashedPassword,
      team: dto.team?.trim().toUpperCase(),
      squad: dto.squad?.trim().toUpperCase()
    });
    return newUser.save();
  }

  async findUserByEmail(email: string) {
    return this.userRepository.findOne({ email: { $regex: `^${email}$`, $options: 'i' } });
  }

  async login(email: string, password: string): Promise<LoginResponseDto> {
    const user = await this.findUserByEmail(email);
    if (!user) {
      throw new UnauthorizedException("Invalid credentials");
    }
    const hashedPassword = user?.password || '';
    const isVerified = await argon2.verify(hashedPassword, password);
    if (!isVerified) {
      throw new UnauthorizedException("Invalid credentials");
    }
    const jwtPayload = {
      userId: user._id,
      email: user.email,
      username: user.username,
      team: user.team,
      squad: user.squad
    };
    const { password: _, _id: __, createdAt: ___, __v: ____, ...userWithoutPassword } = user.toObject();
    const jwtToken = await this.jwtService.signAsync(jwtPayload);
    return {
      isSuccessful: true,
      token: jwtToken,
      user: userWithoutPassword
    };
  }

  async validateToken(token: string): Promise<boolean> {
    try {
      const decoded = await this.jwtService.verifyAsync(token);
      return !!decoded;
    } catch (error) {
      return false;
    }
  }
}

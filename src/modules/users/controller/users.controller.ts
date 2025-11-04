import { Controller, Get, Post, Body, Param } from '@nestjs/common';
import { UsersService } from '../services/users.service'; // Updated path
import { CreateUserDto } from '../dtos/create-user.dto'; // Updated path

@Controller('users')
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  @Post()
  create(@Body() createUserDto: CreateUserDto) {
    return this.usersService.createUser(createUserDto);
  }

  @Get()
  findAll() {
    return this.usersService.findUserByEmail("123"); // Example email
  }

  @Get(':id')
  findOne(@Param('id') id: string) {
    return this.usersService.findUserByEmail(id);
  }
}
import { Controller, Get, Post, Body, Param } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiParam, ApiBody } from '@nestjs/swagger';
import { UsersService } from '../services/users.service'; // Updated path
import { CreateUserDto } from '../dtos/create-user.dto'; // Updated path

@ApiTags('users')
@Controller('users')
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  @Post()
  @ApiOperation({ summary: 'Create a new user', description: 'Creates a new user in the system' })
  @ApiBody({ type: CreateUserDto })
  @ApiResponse({ status: 201, description: 'User created successfully' })
  @ApiResponse({ status: 400, description: 'Invalid input data' })
  create(@Body() createUserDto: CreateUserDto) {
    return this.usersService.createUser(createUserDto);
  }

  @Get()
  @ApiOperation({ summary: 'Get all users', description: 'Retrieves all users from the database' })
  @ApiResponse({ status: 200, description: 'Successfully retrieved users' })
  findAll() {
    return this.usersService.findUserByEmail("123"); // Example email
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get user by ID/email', description: 'Retrieves a specific user by ID or email' })
  @ApiParam({ name: 'id', description: 'User ID or email', example: 'user@example.com' })
  @ApiResponse({ status: 200, description: 'User found successfully' })
  @ApiResponse({ status: 404, description: 'User not found' })
  findOne(@Param('id') id: string) {
    return this.usersService.findUserByEmail(id);
  }
}
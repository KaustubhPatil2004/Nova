import { Controller, Get, Post, Body, Param, ConflictException, Req, Query } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiParam, ApiBody } from '@nestjs/swagger';
import { UsersService } from '../services/users.service'; // Updated path
import { CreateUserDto } from '../dtos/create-user.dto'; // Updated path
import { LoginDto } from '../dtos/login.dto';
import { Public } from 'src/auth/public.decorator';

@ApiTags('user')
@Controller('user')
export class UsersController {
  constructor(private readonly usersService: UsersService) { }

  @Public()
  @Post()
  @ApiOperation({ summary: 'Create a new user', description: 'Creates a new user in the system' })
  @ApiBody({ type: CreateUserDto })
  @ApiResponse({ status: 201, description: 'User created successfully' })
  @ApiResponse({ status: 400, description: 'Invalid input data' })
  @ApiResponse({ status: 409, description: 'Conflict: User already exists' })
  async create(@Body() createUserDto: CreateUserDto) {
    try {
      await this.usersService.createUser(createUserDto);
      return {
        success: true,
        message: 'User created successfully'
      };
    } catch (error) {
      if(error.statusCode && error.statusCode === 409) {
        throw new ConflictException({message: error.message});
      }
      return {
        success: false,
        message: 'User creation failed',
        error: error.message || 'Internal Server Error'
      }
    }
  }

  @Public()
  @Post('login')
  @ApiOperation({ summary: 'User login', description: 'Authenticates a user with email and password' })
  @ApiBody({ type: LoginDto })
  @ApiResponse({ status: 200, description: 'User authenticated successfully' })
  async login(@Body() loginDto: LoginDto) {
    return await this.usersService.login(loginDto.email, loginDto.password);
  }

  @Public()
  @Get("/validate-token")
  async validateToken(@Query("token") token:string) {
    const isValid = await this.usersService.validateToken(token);
    return {
      isValid: isValid,
      message: isValid ? 'Token is valid' : 'Token is invalid'
    };
  }

}
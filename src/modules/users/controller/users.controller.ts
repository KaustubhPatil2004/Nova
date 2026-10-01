import { Controller, Get, Post, Body, Param, ConflictException, Req, Query, Delete, HttpException, HttpStatus } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiParam, ApiBody } from '@nestjs/swagger';
import { UsersService } from '../services/users.service'; // Updated path
import { CreateUserDto } from '../dtos/create-user.dto'; // Updated path
import { LoginDto } from '../dtos/login.dto';
import { Public } from 'src/auth/public.decorator';
import { JwtPayload } from 'src/auth/jwt-payload.interface';

@ApiTags('user')
@Controller('user')
export class UsersController {
  constructor(private readonly usersService: UsersService) { }

  // @Public()
  @Post()
  @ApiOperation({ summary: 'Create a new user', description: 'Creates a new user in the system' })
  @ApiBody({ type: CreateUserDto })
  @ApiResponse({ status: 201, description: 'User created successfully' })
  @ApiResponse({ status: 400, description: 'Invalid input data' })
  @ApiResponse({ status: 409, description: 'Conflict: User already exists' })
  async create(@Body() createUserDto: CreateUserDto, @Req() req:any) {
    try {
      const jwtPayload = req.user as JwtPayload;
      const { id: userId, emailSent } = await this.usersService.createUser(createUserDto, jwtPayload);
      return {
        success: true,
        message: emailSent
          ? 'User created successfully'
          : 'User created successfully, but the welcome email failed to send — share their credentials manually or trigger a resend.',
        userId: userId,
        emailSent,
      };
    } catch (error : any) {
      if(error.statusCode && error.statusCode === 409) {
        throw new ConflictException({message: error.message});
      }
      throw new  HttpException({
        success: false,
        message: 'User creation failed',
        error: error.message || 'Internal Server Error'
      }, HttpStatus.FAILED_DEPENDENCY); 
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

  @Get('/summary')
  @ApiOperation({ summary: 'Get user summary', description: 'Retrieves a summary of users by team and squad' })
  @ApiResponse({ status: 200, description: 'User summary retrieved successfully' })
  async getUserSummary(@Req() req) {
    const jwtPayload = req.user as JwtPayload;
    return await this.usersService.getUserSummary(jwtPayload);
  }

  @Post('/:id/add-teamsquad')
  @ApiOperation({ summary: 'Add team and squad to user', description: 'Adds a new team and squad to a user' })
  @ApiParam({ name: 'id', description: 'User ID' })
  @ApiBody({ schema: { type: 'object', properties: { team: { type: 'string' }, squad: { type: 'string' } } } })
  @ApiResponse({ status: 200, description: 'Team and squad added successfully' })
  async addAssignment(@Param('id') id: string, @Body() body: { team: string; squad: string;}, @Req() req) {
    const jwtPayload = req.user as JwtPayload;
    try{
      await this.usersService.addTeamSquad(id, body.team, body.squad, jwtPayload);
      return {
        success: true,
        message: 'Team and squad added successfully'
      }
    }catch (error : any) {
      throw error;
    }
  }

  @Post('/:id/remove-teamsquad')
  @ApiOperation({ summary: 'Remove team and squad from user', description: 'Removes a team and squad from a user' })
  @ApiParam({ name: 'id', description: 'User ID' })
  @ApiBody({ schema: { type: 'object', properties: { team: { type: 'string' }, squad: { type: 'string' } } } })
  @ApiResponse({ status: 200, description: 'Team and squad removed successfully' })
  async removeAssignment(@Param('id') id: string, @Body() body: { team: string; squad: string;}, @Req() req) {
    const jwtPayload = req.user as JwtPayload;
    try{
      await this.usersService.removeTeamSquad(id, body.team, body.squad, jwtPayload);
      return {
        success: true,
        message: 'Team and squad removed successfully'
      }
    }catch (error : any) {
      throw error;
    }
  }

  @Delete('/:id')
  @ApiOperation({ summary: 'Delete a user', description: 'Deletes a user by ID' })
  @ApiParam({ name: 'id', description: 'User ID' })
  @ApiResponse({ status: 200, description: 'User deleted successfully' })
  async deleteUser(@Param('id') id: string, @Req() req) {
    const jwtPayload = req.user as JwtPayload;
    try{
      await this.usersService.deleteUser(id, jwtPayload);
      return {
        success: true,
        message: 'User deleted successfully'
      }
    }catch (error : any) {
      throw error;
    }
  }
}

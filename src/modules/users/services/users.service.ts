// src/modules/users/users.service.ts
import { Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { CreateUserDto } from '../dtos/create-user.dto';
import { InjectModel } from '@nestjs/mongoose';
import { UserDocument, User, UserRole, TeamSquad } from '../schema/users.schema';
import { Model } from 'mongoose';
import * as argon2 from 'argon2';
import { LoginResponseDto } from '../dtos/login.dto';
import { JwtPayload } from 'src/auth/jwt-payload.interface';
import { UserSummaryDto } from '../dtos/user-summary.dto';
import { MailService } from 'src/modules/mail/service/mail.service';
import { genericTemplateData } from 'src/modules/mail/dtos/template-data.dto';

@Injectable()
export class UsersService {
  private readonly userRepository: Model<UserDocument>;
  constructor(
    @InjectModel(User.name) private userModel: Model<UserDocument>,
    private jwtService: JwtService,
    private mailService: MailService
  ) {
    this.userRepository = userModel;
  }

  generatePassword(email: string): string {
    const randomString = Math.random().toString(36).slice(-3);
    return `${email.split('@')[0]}@${randomString}`;
  }

  async createUser(dto: CreateUserDto, jwtPayload: JwtPayload) {
    if (jwtPayload.role !== UserRole.ADMIN) {
      throw new UnauthorizedException("Only admins can create new users");
    }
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
    const password = this.generatePassword(dto.email);
    const hashedPassword = await argon2.hash(password);

    // Build teams array from input
    const teams: TeamSquad[] = dto.teams && dto.teams.length > 0
      ? dto.teams.map(t => ({
        team: t.team?.trim().toUpperCase(),
        squad: t.squad?.trim().toUpperCase()
      }))
      : dto.team && dto.squad
        ? [{ team: dto.team.trim().toUpperCase(), squad: dto.squad.trim().toUpperCase() }]
        : [];

    const newUser = new this.userRepository({
      ...dto,
      password: hashedPassword,
      // Legacy fields for backward compatibility
      team: dto.team?.trim().toUpperCase(),
      squad: dto.squad?.trim().toUpperCase(),
      // New multi-team fields
      teams: teams,
      role: dto.role || UserRole.USER,
      activeTeam: teams.length > 0 ? teams[0].team : dto.team?.trim().toUpperCase(),
      activeSquad: teams.length > 0 ? teams[0].squad : dto.squad?.trim().toUpperCase(),
    });
    const newUser1 = await newUser.save();
    const mailData: genericTemplateData = {
      subject: "Welcome to NOVA",
      data: {
        userName: newUser.username,
        email: newUser.email,
        password: password,
        team: newUser.teams[0].team || newUser.team,
        squad: newUser.teams[0].squad || newUser.squad,
        adminEmail: jwtPayload.email
      },
      toRecipients: newUser.email
    };
    // The password is argon2-hashed before it's ever saved — it's a one-way hash, so there is
    // no "look it up and share it manually" recovery once the welcome email (the only place
    // the plaintext password is ever shown) fails to send. Delete-and-retry (fresh password,
    // fresh attempt) is the only real recovery, so the rollback here is correct. What wasn't
    // correct was hiding the real reason behind a generic wrapper — surface the actual cause.
    try {
      await this.mailService.sendMail(mailData, "ADD_USER");
    } catch (error : any) {
      const detail = error?.response?.data?.message || error?.response?.data || error?.message || 'Unknown error';
      console.error('Failed to send welcome email, rolling back user creation:', newUser.email, detail);
      await newUser1.deleteOne();
      throw new Error(`Failed to send welcome email: ${typeof detail === 'string' ? detail : JSON.stringify(detail)}`);
    }
    return newUser1._id;
  }

  async findUserByEmail(email: string): Promise<UserDocument | null> {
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

    // Build teams array - migrate from legacy if needed
    const teams: TeamSquad[] = user.teams && user.teams.length > 0
      ? user.teams
      : user.team && user.squad
        ? [{ team: user.team, squad: user.squad }]
        : [];

    // Determine active team/squad — trust the persisted active selection only if it still
    // matches a team the user currently belongs to; otherwise fall back to the first live team.
    // Admins are exempt from the membership check: switchTeam() lets them select any team
    // regardless of their own teams[], so requiring membership here would silently revert
    // that choice on every subsequent login.
    const persistedIsValid = !!user.activeTeam &&
      (user.role === UserRole.ADMIN || teams.some(t => t.team === user.activeTeam && t.squad === user.activeSquad));
    const activeTeam = persistedIsValid ? user.activeTeam! : (teams.length > 0 ? teams[0].team : user.team) || '';
    const activeSquad = persistedIsValid ? user.activeSquad! : (teams.length > 0 ? teams[0].squad : user.squad) || '';

    const userObj = user.toObject();
    const jwtPayload: JwtPayload = {
      userId: String(userObj._id),
      email: user.email,
      username: user.username || '',
      role: user.role || UserRole.USER,
      teams: teams,
      activeTeam: activeTeam,
      activeSquad: activeSquad,
      isAdmin: user.role === UserRole.ADMIN,
    };

    const { password: _, _id: __, createdAt: ___, __v: ____, ...userWithoutPassword } = user.toObject();
    const jwtToken = await this.jwtService.signAsync(jwtPayload);

    return {
      isSuccessful: true,
      token: jwtToken,
      user: {
        ...userWithoutPassword,
        teams: teams,
        role: user.role || UserRole.USER,
        activeTeam: activeTeam,
        activeSquad: activeSquad,
      }
    };
  }

  async validateToken(token: string): Promise<boolean> {
    try {
      const decoded = await this.jwtService.verifyAsync(token);
      return !!decoded;
    } catch (error : any) {
      return false;
    }
  }

  async switchTeam(userId: string, teamName: string, squadName: string): Promise<{ token: string }> {
    const user = await this.userRepository.findById(userId) as UserDocument | null;
    if (!user) {
      throw new UnauthorizedException("User not found");
    }

    // Check if user has access to this team
    const hasAccess = user.role === UserRole.ADMIN ||
      user.teams?.some(t => t.team === teamName && t.squad === squadName);

    if (!hasAccess) {
      throw new UnauthorizedException("You don't have access to this team/squad");
    }

    // Update active team/squad in database
    user.activeTeam = teamName;
    user.activeSquad = squadName;
    await user.save();

    // Generate new token with updated active team
    const teams: TeamSquad[] = user.teams && user.teams.length > 0
      ? user.teams
      : user.team && user.squad
        ? [{ team: user.team, squad: user.squad }]
        : [];

    const userObjSwitch = user.toObject();
    const jwtPayload: JwtPayload = {
      userId: String(userObjSwitch._id),
      email: user.email,
      username: user.username || '',
      role: user.role || UserRole.USER,
      teams: teams,
      activeTeam: teamName,
      activeSquad: squadName,
      isAdmin: user.role === UserRole.ADMIN,
    };

    const jwtToken = await this.jwtService.signAsync(jwtPayload);
    return { token: jwtToken };
  }

  async addTeamToUser(userId: string, team: string, squad: string): Promise<UserDocument | null> {
    return this.userRepository.findByIdAndUpdate(
      userId,
      { $addToSet: { teams: { team: team.trim().toUpperCase(), squad: squad.trim().toUpperCase() } } },
      { new: true }
    );
  }

  async removeTeamFromUser(userId: string, team: string, squad: string): Promise<UserDocument | null> {
    return this.userRepository.findByIdAndUpdate(
      userId,
      { $pull: { teams: { team: team.trim().toUpperCase(), squad: squad.trim().toUpperCase() } } },
      { new: true }
    );
  }

  async setUserRole(userId: string, role: UserRole): Promise<UserDocument | null> {
    return this.userRepository.findByIdAndUpdate(
      userId,
      { role: role },
      { new: true }
    );
  }

  async getUserSummary(jwtPayload: JwtPayload): Promise<UserSummaryDto[]> {
    if (jwtPayload.role !== UserRole.ADMIN) {
      throw new UnauthorizedException("Only admins can access user summary");
    }
    const result = await this.userRepository.find({ role: UserRole.USER }).select('_id email username firstName lastName isActive teams').lean();

    return result.map(item => ({
      id: item._id.toString(),
      email: item.email || "",
      username: item.username || "",
      firstName: item.firstName || "",
      lastName: item.lastName || "",
      isActive: item.isActive,
      teams: item.teams || []
    }));
  }

  async addTeamSquad(id: string, team: string, squad: string, jwtPayload: JwtPayload) {
    if (jwtPayload.role !== UserRole.ADMIN) {
      throw new UnauthorizedException("Only admins can add team/squad to users");
    }
    const user = await this.userRepository.findById(id);
    if (!user) {
      throw new UnauthorizedException("User not found");
    }
    const existingTeams = user.teams || [];
    existingTeams.push({ team: team.trim().toUpperCase(), squad: squad.trim().toUpperCase() });
    user.teams = existingTeams;
    return user.save();
  }

  async removeTeamSquad(id: string, team: string, squad: string, jwtPayload: JwtPayload) {
    if (jwtPayload.role !== UserRole.ADMIN) {
      throw new UnauthorizedException("Only admins can remove team/squad from users");
    }
    const user = await this.userRepository.findById(id);
    if (!user) {
      throw new UnauthorizedException("User not found");
    }
    const existingTeams = user.teams || [];
    user.teams = existingTeams.filter(t => !(t.team === team.trim().toUpperCase() && t.squad === squad.trim().toUpperCase()));
    return user.save();
  }

  async deleteUser(id: string, jwtPayload: JwtPayload) {
    if (jwtPayload.role !== UserRole.ADMIN) {
      throw new UnauthorizedException("Only admins can delete users");
    }
    // const user = await this.userRepository.findById(id);
    // if(!user) {
    //   throw new UnauthorizedException("User not found");
    // }
    return this.userRepository.findByIdAndDelete(id);
  }
}

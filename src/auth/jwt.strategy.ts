import { Injectable, UnauthorizedException } from '@nestjs/common';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { UsersService } from '../modules/users/services/users.service';
import { JwtPayload, TeamSquad } from './jwt-payload.interface';
import { UserRole } from 'src/modules/users/schema/users.schema';

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  constructor(private usersService: UsersService) {
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      ignoreExpiration: false,
      secretOrKey: process.env['JWT_SECRET'] || "",
    });
  }

  async validate(payload: any): Promise<JwtPayload> {
    const user = await this.usersService.findUserByEmail(payload.email);
    if (!user) {
      throw new UnauthorizedException('Invalid token');
    }

    // Build teams array - support both old and new token formats
    const teams: TeamSquad[] = payload.teams && payload.teams.length > 0
      ? payload.teams
      : payload.team && payload.squad
        ? [{ team: payload.team, squad: payload.squad }]
        : user.teams && user.teams.length > 0
          ? user.teams
          : user.team && user.squad
            ? [{ team: user.team, squad: user.squad }]
            : [];

    const role = payload.role || user.role || UserRole.USER;

    // Determine active team/squad — trust the persisted active selection only if it still
    // matches a team the user currently belongs to; otherwise fall back to the first live team.
    // Admins are exempt from the membership check: switchTeam() lets them select any team
    // regardless of their own teams[], so requiring membership here would silently revert
    // that choice on every subsequent request.
    const persistedIsValid = !!user.activeTeam &&
      (role === UserRole.ADMIN || (user.teams || []).some(t => t.team === user.activeTeam && t.squad === user.activeSquad));
    const activeTeam = persistedIsValid ? user.activeTeam! : (user.teams?.[0]?.team || user.team || payload.activeTeam || '');
    const activeSquad = persistedIsValid ? user.activeSquad! : (user.teams?.[0]?.squad || user.squad || payload.activeSquad || '');

    return {
      userId: payload.userId,
      email: payload.email,
      username: payload.username || user.username || '',
      role: role,
      teams: teams,
      activeTeam: activeTeam,
      activeSquad: activeSquad,
      isAdmin: role === UserRole.ADMIN,
    };
  }
}
import { Injectable } from '@nestjs/common';
import { JwtPayload } from 'src/auth/jwt-payload.interface';
import { UserRole } from 'src/modules/users/schema/users.schema';

@Injectable()
export class AccessControlService {
  /**
   * Get MongoDB filter for team-based access
   * Admin users get access to all data
   */
  getTeamFilter(jwtPayload: JwtPayload, teamField: string = 'team'): object {
    // Admin has access to everything
    if (jwtPayload.role === UserRole.ADMIN || jwtPayload.isAdmin) {
      return {}; // No filter - access all
    }

    // Get all teams the user belongs to
    const userTeams = jwtPayload.teams.map(t => t.team);

    return {
      $or: [
        { [teamField]: { $in: userTeams } },
        { [teamField]: { $exists: false } },
        { [teamField]: null },
        { [teamField]: '' }
      ]
    };
  }

  /**
   * Check if user has access to a specific team
   */
  hasTeamAccess(jwtPayload: JwtPayload, team: string | undefined): boolean {
    if (jwtPayload.role === UserRole.ADMIN || jwtPayload.isAdmin) {
      return true;
    }
    if (!team) return true; // No team restriction
    return jwtPayload.teams.some(t => t.team === team);
  }

  /**
   * Get the active team/squad for creating new records
   */
  getActiveTeamSquad(jwtPayload: JwtPayload): { team: string; squad: string } {
    return {
      team: jwtPayload.activeTeam,
      squad: jwtPayload.activeSquad
    };
  }

  /**
   * Check if user is admin
   */
  isAdmin(jwtPayload: JwtPayload): boolean {
    return jwtPayload.role === UserRole.ADMIN || jwtPayload.isAdmin;
  }
}
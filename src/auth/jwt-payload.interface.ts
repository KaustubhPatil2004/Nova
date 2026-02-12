import { UserRole } from 'src/modules/users/schema/users.schema';

export interface TeamSquad {
  team: string;
  squad: string;
}

export interface JwtPayload {
  userId: string;
  email: string;
  username: string;
  role: UserRole;
  teams: TeamSquad[];       // All teams user belongs to
  activeTeam: string;       // Currently selected team
  activeSquad: string;      // Currently selected squad
  isAdmin: boolean;         // Convenience flag
}
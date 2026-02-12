import { IsEmail, IsString } from "class-validator";
import { UserRole, TeamSquad } from "../schema/users.schema";

export class LoginDto {
    @IsString()
    @IsEmail()
    email: string;
    @IsString()
    password: string;
}

export class LoginResponseDto {
    isSuccessful: boolean;
    token: string;
    user: {
        email: string;
        username?: string;
        firstName?: string;
        lastName?: string;
        isActive: boolean;
        // Legacy fields
        team?: string;
        squad?: string;
        // New multi-team fields
        teams?: TeamSquad[];
        role?: UserRole;
        activeTeam?: string;
        activeSquad?: string;
    };
}
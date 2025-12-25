import { IsEmail, IsString } from "class-validator";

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
        team?: string;
        squad?: string;
    };
}
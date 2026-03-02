import { IS_ALPHA, IsEmail, IsString } from "class-validator";
import { TeamSquad } from "../schema/users.schema";

export class UserSummaryDto {
    id: string;

    @IsEmail()
    email: string;

    @IsString()
    username: string;

    @IsString()
    firstName: string;

    @IsString()
    lastName: string;

    @IsString()
    isActive: boolean;

    @IsString()
    teams: TeamSquad[];
}
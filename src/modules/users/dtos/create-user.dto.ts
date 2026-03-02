import { Transform, Type } from "class-transformer";
import { IsArray, IsEmail, IsEnum, IsOptional, IsString, ValidateNested } from "class-validator";
import { UserRole } from "../schema/users.schema";

export class TeamSquadDto {
  @IsString()
  @Transform(({ value }) => value?.trim().toUpperCase())
  team: string;

  @IsString()
  @Transform(({ value }) => value?.trim().toUpperCase())
  squad: string;
}

export class CreateUserDto {
  @IsString()
  @Transform(({ value }) => value?.trim())
  @IsEmail()
  readonly email: string;

  @IsString()
  @Transform(({ value }) => value?.trim())
  readonly username: string;

  @IsOptional()
  @IsString()
  @Transform(({ value }) => value?.trim())
  readonly firstName?: string;

  @IsOptional()
  @IsString()
  @Transform(({ value }) => value?.trim())
  readonly lastName?: string;

  // Legacy fields - kept for backward compatibility
  @IsOptional()
  @IsString()
  @Transform(({ value }) => value?.trim())
  readonly team?: string;

  @IsOptional()
  @IsString()
  @Transform(({ value }) => value?.trim())
  readonly squad?: string;

  // New multi-team fields
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => TeamSquadDto)
  readonly teams?: TeamSquadDto[];

  @IsOptional()
  @IsEnum(UserRole)
  readonly role?: UserRole;
}
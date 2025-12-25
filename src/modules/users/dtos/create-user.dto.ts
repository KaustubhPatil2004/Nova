import { Transform } from "class-transformer";
import { IsEmail, IsString } from "class-validator";

export class CreateUserDto {
  @IsString()
  @Transform(({ value }) => value?.trim())
  @IsEmail()
  readonly email: string;
  @IsString()
  @Transform(({ value }) => value?.trim())
  readonly username: string;
  @IsString()
  @Transform(({ value }) => value?.trim())
  readonly password: string;
  readonly firstName?: string;
  readonly lastName?: string;
  @IsString()
  @Transform(({ value }) => value?.trim())
  readonly team: string;
  @IsString()
  @Transform(({ value }) => value?.trim())
  readonly squad: string;
}
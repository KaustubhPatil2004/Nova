import { IsNotEmpty, IsOptional, IsString, MinLength } from "class-validator";

export class CreateContextDto {
    @IsString()
    @IsNotEmpty()
    @MinLength(3)
    name:string;

    @IsString()
    @IsOptional()
    description:string;
}
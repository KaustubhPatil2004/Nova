import { IsNotEmpty, IsOptional, IsString } from "class-validator";

export class TestActionCreateDto {
    @IsString()
    @IsNotEmpty()
    actionName: string;

    @IsString()
    @IsNotEmpty()
    context: string;

    @IsString()
    @IsOptional()
    description?: string;
}
import { IsBoolean, IsOptional, IsString } from "class-validator";

export class SaveGlobalPropertyDto {
    @IsString()
    @IsOptional()
    id?: string;

    @IsString()
    propertyName: string;

    @IsString()
    propertyValue: string;

    @IsString()
    appEnvironment: string;

    @IsBoolean()
    @IsOptional()
    isProtected: boolean;
}

export class GlobalPropertiesResponseDto {
    @IsString()
    id: string;
    @IsString()
    globalProperty: string;
    @IsString()
    @IsOptional()
    value: string;
    @IsString()
    appEnvironment: string;
    @IsBoolean()
    isProtected: boolean;
}
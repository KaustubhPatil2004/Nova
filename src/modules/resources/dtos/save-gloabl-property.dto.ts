import { IsBoolean, IsOptional, IsString } from "class-validator";

export class SaveGlobalPropertyDto {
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
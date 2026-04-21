import { IsNumber, IsOptional, IsString } from "class-validator";

export class ExportDataDto {
    @IsNumber()
    stepOrder: number;
    @IsString()
    action: string;
    @IsString()
    actionId: string;
    @IsOptional()
    locator?: ExportLocatorDto;
}

export class ExportLocatorDto {
    @IsString()
    name: string; //username, password
    @IsString()
    value: string; //xpath,css, id, name, className, linkText, partialLinkText, tagName
}
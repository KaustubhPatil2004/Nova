import { IsDate, IsNumber, IsOptional, IsString } from "class-validator";
import { Type } from "class-transformer";

export class ReportingArcBody {
    @IsDate()
    @Type(() => Date)
    test_date: Date;

    @IsString()
    environment: string;

    @IsString()
    team_name: string;

    @IsString()
    squad_name: string;

    @IsString()
    suite_name: string;

    @IsNumber()
    total_tc: number;

    @IsNumber()
    total_pass_tc: number;

    @IsNumber()
    total_failed_tc: number;

    @IsNumber()
    skipped_tc: number;

    @IsString()
    @IsOptional()
    azure_link?: string;

    @IsString()
    source: string;

    @IsString()
    @IsOptional()
    company?: string;
}
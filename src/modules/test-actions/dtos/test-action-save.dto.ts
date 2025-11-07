import { IsString, IsNotEmpty, IsOptional, IsArray, ValidateNested, IsDateString, IsNumber, Min } from "class-validator";
import { TestActionStepDto } from "./test-action-step.dto";
import { Type } from 'class-transformer';


export class TestActionSaveDto {
    @IsString()
    @IsNotEmpty()
    actionName: string;

    @IsString()
    @IsNotEmpty()
    context: string;

    @IsString()
    @IsOptional()
    description?: string;

    @IsArray()
    @ValidateNested({ each: true })
    @Type(() => TestActionStepDto)
    steps: TestActionStepDto[];

    @IsDateString()
    created: string;

    @IsNumber()
    @Min(0)
    totalSteps: number;

    @IsArray()
    @IsOptional()
    parameters?: any[];
}


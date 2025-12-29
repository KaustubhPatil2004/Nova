import { IsString, IsNotEmpty, IsOptional, IsArray, ValidateNested, IsDateString, IsNumber, Min, IsBoolean, IsEnum } from "class-validator";
import { TestActionStepDto } from "./test-action-step.dto";
import { Type } from 'class-transformer';

export class TestActionParameterDto {
    @IsString()
    @IsOptional()
    name?: string;

    @IsString()
    @IsOptional()
    type?: string;

    @IsString()
    @IsOptional()
    value?: string;

    @IsBoolean()
    @IsOptional()
    required?: boolean;

    @IsString()
    @IsOptional()
    description?: string;

    @IsEnum(['input', 'output', 'inputoutput', 'local'])
    @IsOptional()
    paramType?: 'input' | 'output' | 'inputoutput' | 'local';
}

export class TestActionUpdateDto {
    @IsString()
    @IsNotEmpty()
    id: string;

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
    // @ValidateNested({ each: true })
    @Type(() => TestActionStepDto)
    steps: TestActionStepDto[];

    @IsDateString()
    modifiedAt: string;

    @IsNumber()
    @Min(0)
    totalSteps: number;

    @IsArray()
    @ValidateNested({ each: true })
    @Type(() => TestActionParameterDto)
    @IsOptional()
    parameters?: TestActionParameterDto[];
}


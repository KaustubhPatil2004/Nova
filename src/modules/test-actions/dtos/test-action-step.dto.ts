import { IsArray, IsNotEmpty, IsNumber, IsOptional, IsString, ValidateNested } from "class-validator";
import { LoopConfig, StatementCondition, PlaywrightStep, StepParameter } from "../schema/playwright-step.schema";
import { Type } from "class-transformer";

export class StepParameterDto {
    @IsString()
    @IsNotEmpty()
    name: string;

    @IsString()
    @IsNotEmpty()
    type: string;

    @IsString()
    @IsOptional()
    value?: string;
}

export class TestActionStepDto {
    @IsNumber()
    @IsNotEmpty()
    stepOrder: number;
    @IsString()
    @IsNotEmpty()
    action?: string;
    @IsString()
    @IsNotEmpty()
    actionId?: string;
    @IsArray()
    @ValidateNested({ each: true })
    @Type(() => StepParameterDto)
    @IsOptional()
    parameters?: StepParameterDto[];
    @IsString()
    @IsOptional()
    timestamp: string;
    @IsNotEmpty()
    stepType: 'ACTION' | 'STATEMENT';
    @IsString()
    @IsOptional()
    statementType?: string;
    @IsOptional()
    @Type(() => LoopConfig)
    loopConfig?: LoopConfig;
    @Type(() => StatementCondition)
    @IsOptional()
    condition?: StatementCondition;
   @IsArray()
    @ValidateNested({ each: true })
    @Type(() => TestActionStepDto)
    @IsOptional()
    body?: TestActionStepDto[];
}
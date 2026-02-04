import { IsArray, IsEnum, IsNotEmpty, IsNumber, IsOptional, IsString } from "class-validator";
import { LoopConfig, StatementCondition, PlaywrightStep, StepParameter } from "../schema/playwright-step.schema";
import { Type } from "class-transformer";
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
    @Type(() => StepParameter)
    @IsOptional()
    parameters: StepParameter[];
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
    @Type(() => PlaywrightStep)
    @IsOptional()
    @IsArray()
    body?: PlaywrightStep[];
}
import { Prop, Schema, SchemaFactory } from "@nestjs/mongoose";
import { IsBase64 } from "class-validator";

@Schema({_id: false})
export class ErrorDetails{
    @Prop({type: Number})
    failedStepNo: number;
    @Prop({type: String})
    failedAction: string;
    @Prop({type: String})
    errorMessage: string;
    @Prop({type: String})
    screenshotBase64?: string;
}
export const ErrorDetailsSchema = SchemaFactory.createForClass(ErrorDetails);

@Schema({collection: "TestExecutionLog"})
export class TestExecutionLog {
    @Prop({type: String})
    executionId: string;
    @Prop({type: String})
    status: string
    @Prop({type: String})
    testName: string;
    @Prop({type: String})
    testCaseId: string;
    @Prop({type: Date})
    executionStartedAt: Date;
    @Prop({type: Date})
    executionCompletedAt: Date;
    @Prop({type: ErrorDetailsSchema})
    errorDetails?: ErrorDetails;
    @Prop({type: String})
    executedBy?: string;
    @Prop({type: String})
    browser?: string;
    @Prop({type: String})
    trigger?: 'MANUAL' | 'SCHEDULED' | 'CI/CD';
}
export const TestExecutionLogSchema = SchemaFactory.createForClass(TestExecutionLog);
export type TestExecutionLogDocument = TestExecutionLog & Document;


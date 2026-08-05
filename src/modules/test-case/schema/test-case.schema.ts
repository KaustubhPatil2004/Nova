import { Prop, Schema, SchemaFactory } from "@nestjs/mongoose"
import { Document } from "mongoose";
import { TestActionParameter, TestActionSchema } from "src/modules/test-actions/schema/test-actions.schema";

@Schema({ _id: false })
export class TestCaseAction {
    @Prop({ type: String })
    actionId: string;
    @Prop({ type: [TestActionParameter] })
    parameters?: TestActionParameter[];
}

export const TestCaseActionSchema = SchemaFactory.createForClass(TestCaseAction);


@Schema({ collection: "TestCase" })
export class TestCaseSchema {
    @Prop({ type: String })
    testName: string;
    @Prop({ type: String })
    testId: string;
    @Prop({ type: [TestCaseActionSchema] })
    actions: TestCaseAction[];
    @Prop({ type: String })
    createdBy: string;
    @Prop({ type: Date, default: Date.now })
    createdAt: Date;
    @Prop({ type: String })
    modifiedBy: string;
    @Prop({ type: Date, default: Date.now })
    modifiedAt: Date;
    @Prop({ type: String, enum: ['ACTIVE', 'INACTIVE', 'EDITING'], default: 'ACTIVE' })
    status: string;
    @Prop({ type: Date })
    lastRunAt?: Date;
    @Prop({ type: String, enum: ['PASSED', 'FAILED', 'SKIPPED'] })
    lastRunStatus?: string;
    @Prop({ type: String })
    team?: string;
    @Prop({ type: String })
    squad?: string;
    @Prop({ type: String, trim: true, maxlength: 50 })
    workflowId?: string;
}
export type TestCaseDocument = TestCaseSchema & Document & { _id: any };
export const TestCaseModel = SchemaFactory.createForClass(TestCaseSchema);

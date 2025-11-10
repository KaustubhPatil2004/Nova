import { Prop, Schema, SchemaFactory } from "@nestjs/mongoose";
import { PlaywrightStep } from "./playwright-step.schema";

export interface TestActionInterface {
    id: string;
    actionName: string;
    description: string;
    steps: PlaywrightStep[];
    context: string;
}

@Schema({collection: "TestAction"})
export class TestActionSchema{
    @Prop({type: String})
    id: string;

    @Prop({type: String})
    context: string;

    @Prop({type: String})
    actionName: string;

    @Prop({type: String})
    description: string;

    @Prop({type: [PlaywrightStep]})
    steps: PlaywrightStep[];

    @Prop({type:Number})
    totalSteps: number;

    @Prop({default: true})
    isActive: boolean;

    @Prop({default: Date.now})
    createdAt: Date;

    @Prop({type: String})
    createdBy: string;

    @Prop({type: String})
    modifiedBy: string;

    @Prop({default: Date.now})
    modifiedAt: Date;

    @Prop({type:[String], default:[], required:false})
    parameters: string[];
}

export const TestAction = SchemaFactory.createForClass(TestActionSchema);
export type TestActionDocument = TestActionSchema & Document;
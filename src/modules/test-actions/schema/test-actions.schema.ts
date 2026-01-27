import { Prop, Schema, SchemaFactory } from "@nestjs/mongoose";
import { PlaywrightStep } from "./playwright-step.schema";

export interface TestActionInterface {
    id: string;
    actionName: string;
    description: string;
    steps: PlaywrightStep[];
    context: string;
}

@Schema({_id: false})
export class TestActionParameter{
    @Prop({type: String})
    name: string;
    @Prop({type: String})
    type: string;
    @Prop({type: String, required:false})
    value?: string;
    @Prop({type: Boolean})
    required?: boolean;
    @Prop({type: String})
    description: string;
    @Prop({type: String, required:false, default:"input"})
    paramType: "input" | "output" | "inputoutput" | "local";
    @Prop({type: String, required:false})
    outputParameterActionId?: string;
}
export const TestActionParameterSchema = SchemaFactory.createForClass(TestActionParameter);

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

    @Prop({type:[TestActionParameterSchema], default:[], required:false})
    parameters: TestActionParameter[];

    @Prop({type: String})
    squad: string;

    @Prop({type: String})
    team: string;

}

export const TestAction = SchemaFactory.createForClass(TestActionSchema);
export type TestActionDocument = TestActionSchema & Document;
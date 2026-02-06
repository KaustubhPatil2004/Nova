import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';

@Schema({ _id: false })
export class LoopConfig {
    loopType: "FOR" | "WHILE" | "FOR_EACH";
    iterator?: string;
    start?: number;
    end?: number;
    step?: number;
    condition?: StatementCondition;
    collection?: string;
    collectionType?: "PARAMETER" | "CUSTOM_LIST";
    itemVariable?: string;
}

@Schema({ _id: false })
export class ConditionItem {
    conditionType: "EXPRESSION" | "ACTION";
    // For EXPRESSION type
    leftOperand?: string;
    leftOperandType?: "PARAMETER" | "CONSTANT";
    comparison?: "==" | "!=" | ">" | "<" | ">=" | "<=" | "contains" | "exists" | "not_exists";
    rightOperand?: string;
    rightOperandType?: "PARAMETER" | "CONSTANT";
    // For ACTION type
    action?: string;
    actionId?: string;
    parameters?: { name: string; value: string; type?:string }[];
    negate?: boolean; // For "is not visible", etc.
}

@Schema({ _id: false })
export class StatementCondition {
    type: "SIMPLE" | "COMPOUND";
    operator?: "AND" | "OR";
    conditions: ConditionItem[];
}


@Schema({ _id: false })
export class StepParameter {
  @Prop({ required: true, type: String })
  name: string;
  @Prop({ required: true, type: String })
  type: string;
  @Prop({ required: false, type: String })
  value?: string;
}

@Schema({ _id: false })
export class PlaywrightStep {
  @Prop({ required: true, type: Number })
  stepOrder: number;
  @Prop({ required: false, trim: true })
  action?: string;
  @Prop({ required: false, trim: true })
  actionId?: string;
  @Prop({ type: Object })
  parameters?: StepParameter[];
  @Prop({ default: Date.now })
  modifiedAt: Date;
  @Prop({ required: true, type: String, enum: ['ACTION', 'STATEMENT'], default: 'ACTION' })
  stepType: 'ACTION' | 'STATEMENT';
  @Prop({ required: false, type: String })
  statementType?: string;
  @Prop({required: false, type: Object})
  loopConfig?: LoopConfig;
  @Prop({required: false, type: Object})
  condition?: StatementCondition;
  @Prop({ required: false, type:Object })
  body?:PlaywrightStep[];
}

export const PlaywrightStepSchema = SchemaFactory.createForClass(PlaywrightStep);
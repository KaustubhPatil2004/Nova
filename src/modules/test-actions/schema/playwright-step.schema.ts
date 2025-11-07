import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';

@Schema({ _id: false })
export class PlaywrightStep {
  @Prop({ required: true, type: Number })
  stepOrder: number;
  @Prop({ required: true, trim: true })
  action: string;
  @Prop({ required: true, trim: true })
  actionId: string;
  @Prop({ type: Object })
  parameters?: { [key: string]: any };
  @Prop({ default: Date.now })
  modifiedAt: Date;
}

export const PlaywrightStepSchema = SchemaFactory.createForClass(PlaywrightStep);
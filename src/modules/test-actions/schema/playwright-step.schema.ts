import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';

@Schema({ _id: false })
export class PlaywrightStep {
  @Prop({ required: true, trim: true })
  stepName: string;

  @Prop({ required: true, trim: true })
  locator: string;

  @Prop({ trim: true })
  parameters?: string[];
}

export const PlaywrightStepSchema = SchemaFactory.createForClass(PlaywrightStep);
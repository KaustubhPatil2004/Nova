import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';
import { GuideEventType } from '../interfaces/guide-tour.interface';

export type GuideTourEventDocument = GuideTourEventModel & Document;

/**
 * Append-only analytics event stream (started / completed / skipped / step viewed / step abandoned).
 * Aggregated on demand for completion rates, average time and most-abandoned step. Kept separate from
 * progress so raw funnel data is never overwritten.
 */
@Schema({ timestamps: true, collection: 'guide_tour_events' })
export class GuideTourEventModel {
  @Prop({ required: true, index: true })
  userId: string;

  @Prop({ required: true, index: true })
  slug: string;

  @Prop({ type: String, enum: GuideEventType, required: true, index: true })
  type: GuideEventType;

  @Prop()
  stepNumber?: number;

  /** Elapsed time since the tour started, for completion/abandonment events. */
  @Prop()
  durationMs?: number;

  @Prop({ type: Object })
  meta?: Record<string, unknown>;
}

export const GuideTourEventSchema = SchemaFactory.createForClass(GuideTourEventModel);

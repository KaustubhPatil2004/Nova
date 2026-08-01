import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';
import { GuideProgressStatus } from '../interfaces/guide-tour.interface';

export type GuideTourProgressDocument = GuideTourProgressModel & Document;

/**
 * Server-side resume point / continuity record — one row per (user, tour). The frontend's localStorage
 * is the fast path for "Resume or Restart?"; this is the durable, cross-device copy and analytics anchor.
 */
@Schema({ timestamps: true, collection: 'guide_tour_progress' })
export class GuideTourProgressModel {
  @Prop({ required: true, index: true })
  userId: string;

  @Prop({ required: true })
  slug: string;

  /** `stepNumber` of the last-viewed step. */
  @Prop({ required: true, default: 1 })
  currentStep: number;

  @Prop({ type: String, enum: GuideProgressStatus, default: GuideProgressStatus.IN_PROGRESS })
  status: GuideProgressStatus;

  @Prop({ default: Date.now })
  startedAt: Date;

  @Prop()
  completedAt?: Date;
}

export const GuideTourProgressSchema = SchemaFactory.createForClass(GuideTourProgressModel);

// One progress record per user per tour.
GuideTourProgressSchema.index({ userId: 1, slug: 1 }, { unique: true });

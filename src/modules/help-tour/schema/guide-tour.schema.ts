import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';
import type { GuidePlacement, GuideStepActionType } from '../interfaces/guide-tour.interface';

/**
 * A single step, stored as an embedded sub-document (no own _id). The optional media/action/meta fields
 * are the future-proofing hooks — videos, GIFs, images, code snippets, conditional/branching logic and
 * role gating can all be added as data without a schema migration.
 */
@Schema({ _id: false })
export class GuideStep {
  @Prop({ required: true })
  stepNumber: number;

  /** Empty string ⇒ a centered/intro step with no highlighted element. */
  @Prop({ default: '' })
  targetId: string;

  @Prop({ required: true })
  title: string;

  @Prop({ required: true })
  description: string;

  @Prop({ type: String, default: 'auto' })
  placement: GuidePlacement;

  @Prop()
  nextButtonText?: string;

  @Prop()
  previousButtonText?: string;

  @Prop()
  image?: string;

  @Prop()
  video?: string;

  @Prop({ type: Object })
  action?: { type: GuideStepActionType; [key: string]: unknown };

  /** Optional per-step route override for cross-page tours. */
  @Prop()
  page?: string;

  @Prop({ type: Object })
  meta?: Record<string, unknown>;
}

export const GuideStepSchema = SchemaFactory.createForClass(GuideStep);

export type GuideTourDocument = GuideTourModel & Document;

/**
 * A complete walkthrough. `slug` is the stable public identifier used by the API and the frontend.
 * `timestamps: true` adds createdAt/updatedAt automatically.
 */
@Schema({ timestamps: true, collection: 'guide_tours' })
export class GuideTourModel {
  @Prop({ required: true })
  title: string;

  @Prop({ required: true, unique: true })
  slug: string;

  /** Route prefix this tour belongs to (drives current-page detection + redirect on the frontend). */
  @Prop({ required: true })
  page: string;

  @Prop({ default: 'HelpOutline' })
  icon: string;

  @Prop({ default: '' })
  description: string;

  @Prop({ default: '' })
  estimatedDuration: string;

  @Prop({ default: true, index: true })
  isPublished: boolean;

  @Prop({ default: 0 })
  order: number;

  @Prop({ type: [GuideStepSchema], default: [] })
  steps: GuideStep[];

  /** Future: restrict a tour to certain roles. Empty ⇒ everyone. */
  @Prop({ type: [String], default: [] })
  roles: string[];

  /** Future: arbitrary metadata (branching config, analytics tags, …). */
  @Prop({ type: Object })
  meta?: Record<string, unknown>;
}

export const GuideTourSchema = SchemaFactory.createForClass(GuideTourModel);

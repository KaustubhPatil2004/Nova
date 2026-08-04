/**
 * Shared contracts for the Help Tour module.
 *
 * These mirror the frontend `modules/helpTour/types/guide.ts` so the exact same JSON shape flows from
 * Mongo → API → React with no translation. Enums back both the Mongoose schemas and the DTO validation.
 */

export type GuidePlacement = 'top' | 'bottom' | 'left' | 'right' | 'auto' | 'center';

export type GuideStepActionType = 'none' | 'click' | 'navigate' | 'input';

export enum GuideProgressStatus {
  IN_PROGRESS = 'in_progress',
  COMPLETED = 'completed',
  SKIPPED = 'skipped',
}

export enum GuideEventType {
  TOUR_STARTED = 'tour_started',
  TOUR_COMPLETED = 'tour_completed',
  TOUR_SKIPPED = 'tour_skipped',
  STEP_VIEWED = 'step_viewed',
  STEP_ABANDONED = 'step_abandoned',
}

export interface IGuideStep {
  stepNumber: number;
  /** Matches a `data-guide-id` on the frontend; empty for a centered/intro step. */
  targetId: string;
  title: string;
  description: string;
  placement?: GuidePlacement;
  nextButtonText?: string;
  previousButtonText?: string;
  image?: string;
  video?: string;
  action?: Record<string, unknown>;
  /** Optional per-step route override for cross-page tours. */
  page?: string;
  meta?: Record<string, unknown>;
}

export interface IGuideTour {
  title: string;
  slug: string;
  page: string;
  icon: string;
  description: string;
  estimatedDuration: string;
  isPublished: boolean;
  order: number;
  steps: IGuideStep[];
  roles?: string[];
  meta?: Record<string, unknown>;
}

/** Aggregated analytics for a single tour. */
export interface IGuideTourAnalytics {
  slug: string;
  started: number;
  completed: number;
  skipped: number;
  completionRate: number;
  averageCompletionMs: number;
  mostAbandonedStep: number | null;
}

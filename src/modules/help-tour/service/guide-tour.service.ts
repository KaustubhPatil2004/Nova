import { Injectable, Logger, NotFoundException, OnModuleInit } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { GuideTourDocument, GuideTourModel } from '../schema/guide-tour.schema';
import {
  GuideTourProgressDocument,
  GuideTourProgressModel,
} from '../schema/guide-tour-progress.schema';
import { GuideTourEventDocument, GuideTourEventModel } from '../schema/guide-tour-event.schema';
import {
  GuideEventType,
  GuideProgressStatus,
  IGuideTourAnalytics,
} from '../interfaces/guide-tour.interface';
import { SaveProgressDto } from '../dtos/save-progress.dto';
import { LogEventDto } from '../dtos/log-event.dto';
import { seedTours } from '../data/seed-tours';

/**
 * All Help Tour business logic:
 *  - read published tours (list omits steps; single tour returns full JSON);
 *  - upsert per-user progress;
 *  - append analytics events + aggregate them on demand;
 *  - seed the default tours on boot (idempotent, upsert-by-slug) so the API works out of the box.
 */
@Injectable()
export class GuideTourService implements OnModuleInit {
  private readonly logger = new Logger(GuideTourService.name);

  constructor(
    @InjectModel(GuideTourModel.name) private readonly tourModel: Model<GuideTourDocument>,
    @InjectModel(GuideTourProgressModel.name)
    private readonly progressModel: Model<GuideTourProgressDocument>,
    @InjectModel(GuideTourEventModel.name)
    private readonly eventModel: Model<GuideTourEventDocument>,
  ) {}

  async onModuleInit(): Promise<void> {
    await this.seedDefaults();
  }

  /** Insert the default tours if they don't already exist. Never overwrites edited content. */
  private async seedDefaults(): Promise<void> {
    try {
      await Promise.all(
        seedTours.map((tour) =>
          this.tourModel.updateOne({ slug: tour.slug }, { $setOnInsert: tour }, { upsert: true }),
        ),
      );
    } catch (err) {
      // Seeding must never crash boot (e.g. transient DB hiccup); the bundled frontend fallback covers it.
      this.logger.warn(`Guide tour seeding skipped: ${(err as Error).message}`);
    }
  }

  /** Published tours as lightweight summaries (with a computed stepCount, without the steps array). */
  async findAllPublished(page?: string): Promise<Record<string, unknown>[]> {
    const match: Record<string, unknown> = { isPublished: true };
    if (page) match.page = page;

    return this.tourModel.aggregate([
      { $match: match },
      { $sort: { order: 1 } },
      { $addFields: { id: { $toString: '$_id' }, stepCount: { $size: '$steps' } } },
      { $project: { steps: 0, _id: 0, __v: 0 } },
    ]);
  }

  /** One published tour with its full steps. 404 if missing/unpublished. */
  async findBySlug(slug: string): Promise<Record<string, unknown>> {
    const tour = await this.tourModel.findOne({ slug, isPublished: true }).lean();
    if (!tour) {
      throw new NotFoundException(`Guide tour "${slug}" not found`);
    }
    const { _id, __v, ...rest } = tour as Record<string, unknown> & { _id: unknown; __v?: unknown };
    return { id: String(_id), ...rest };
  }

  /** Upsert the user's resume point for a tour. */
  async saveProgress(userId: string, dto: SaveProgressDto): Promise<Record<string, unknown>> {
    const set: Record<string, unknown> = {
      currentStep: dto.currentStep,
      status: dto.status,
    };
    if (dto.status === GuideProgressStatus.COMPLETED) {
      set.completedAt = new Date();
    }

    const doc = await this.progressModel
      .findOneAndUpdate(
        { userId, slug: dto.slug },
        { $set: set, $setOnInsert: { userId, slug: dto.slug, startedAt: new Date() } },
        { upsert: true, new: true },
      )
      .lean();
    return doc as Record<string, unknown>;
  }

  /** Append one analytics event. Fire-and-forget from the client's perspective. */
  async logEvent(userId: string, dto: LogEventDto): Promise<{ logged: true }> {
    await this.eventModel.create({ userId, ...dto });
    return { logged: true };
  }

  /** Aggregate the event stream for one tour into a small analytics summary. */
  async getAnalytics(slug: string): Promise<IGuideTourAnalytics> {
    const [started, completed, skipped, durationAgg, abandonAgg] = await Promise.all([
      this.eventModel.countDocuments({ slug, type: GuideEventType.TOUR_STARTED }),
      this.eventModel.countDocuments({ slug, type: GuideEventType.TOUR_COMPLETED }),
      this.eventModel.countDocuments({ slug, type: GuideEventType.TOUR_SKIPPED }),
      this.eventModel.aggregate<{ _id: null; avg: number }>([
        { $match: { slug, type: GuideEventType.TOUR_COMPLETED, durationMs: { $gt: 0 } } },
        { $group: { _id: null, avg: { $avg: '$durationMs' } } },
      ]),
      this.eventModel.aggregate<{ _id: number; count: number }>([
        { $match: { slug, type: GuideEventType.STEP_ABANDONED } },
        { $group: { _id: '$stepNumber', count: { $sum: 1 } } },
        { $sort: { count: -1 } },
        { $limit: 1 },
      ]),
    ]);

    return {
      slug,
      started,
      completed,
      skipped,
      completionRate: started ? Math.round((completed / started) * 100) / 100 : 0,
      averageCompletionMs: Math.round(durationAgg[0]?.avg ?? 0),
      mostAbandonedStep: abandonAgg[0]?._id ?? null,
    };
  }
}

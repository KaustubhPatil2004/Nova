import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { GuideTourController } from './controller/guide-tour.controller';
import { GuideTourService } from './service/guide-tour.service';
import { GuideTourModel, GuideTourSchema } from './schema/guide-tour.schema';
import {
  GuideTourProgressModel,
  GuideTourProgressSchema,
} from './schema/guide-tour-progress.schema';
import { GuideTourEventModel, GuideTourEventSchema } from './schema/guide-tour-event.schema';

/**
 * Self-contained Help Tour module: registers its three collections (tours, progress, events), its
 * controller and service, and seeds default tours on init. It imports nothing from other feature
 * modules, so adding it to AppModule has no effect on existing behaviour.
 */
@Module({
  imports: [
    MongooseModule.forFeature([
      { name: GuideTourModel.name, schema: GuideTourSchema },
      { name: GuideTourProgressModel.name, schema: GuideTourProgressSchema },
      { name: GuideTourEventModel.name, schema: GuideTourEventSchema },
    ]),
  ],
  controllers: [GuideTourController],
  providers: [GuideTourService],
  exports: [GuideTourService],
})
export class HelpTourModule {}

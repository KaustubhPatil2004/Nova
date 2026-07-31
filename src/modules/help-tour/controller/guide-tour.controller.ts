import { Body, Controller, Get, Param, Post, Query, Req } from '@nestjs/common';
import { GuideTourService } from '../service/guide-tour.service';
import { QueryToursDto } from '../dtos/query-tours.dto';
import { SaveProgressDto } from '../dtos/save-progress.dto';
import { LogEventDto } from '../dtos/log-event.dto';
import { JwtPayload } from 'src/auth/jwt-payload.interface';

/**
 * Help Tour API. Stays under the global JWT guard (no `@Public()`), so only authenticated users can
 * read tours or record progress — matching the existing Help module. Every response uses the project's
 * `{ success, data }` envelope.
 *
 *   GET  /help-tour                 -> published tours (summaries; optional ?page=)
 *   GET  /help-tour/:slug           -> one tour with full steps
 *   POST /help-tour/progress        -> upsert the caller's resume point
 *   POST /help-tour/event           -> record one analytics event
 *   GET  /help-tour/analytics/:slug -> aggregated analytics for a tour
 *
 * Note: the literal `analytics/:slug` route is declared before the catch-all `:slug` so it matches first.
 */
@Controller('help-tour')
export class GuideTourController {
  constructor(private readonly guideTourService: GuideTourService) {}

  @Get()
  async list(@Query() query: QueryToursDto) {
    return { success: true, data: await this.guideTourService.findAllPublished(query.page) };
  }

  @Post('progress')
  async saveProgress(@Body() dto: SaveProgressDto, @Req() req: any) {
    const user = req.user as JwtPayload;
    return { success: true, data: await this.guideTourService.saveProgress(user.userId, dto) };
  }

  @Post('event')
  async logEvent(@Body() dto: LogEventDto, @Req() req: any) {
    const user = req.user as JwtPayload;
    return { success: true, data: await this.guideTourService.logEvent(user.userId, dto) };
  }

  @Get('analytics/:slug')
  async analytics(@Param('slug') slug: string) {
    return { success: true, data: await this.guideTourService.getAnalytics(slug) };
  }

  @Get(':slug')
  async getBySlug(@Param('slug') slug: string) {
    return { success: true, data: await this.guideTourService.findBySlug(slug) };
  }
}

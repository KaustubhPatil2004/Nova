import { Controller, Get, Param, Query } from '@nestjs/common';
import { HelpService } from '../service/help.service';
import { HelpSearchQueryDto } from '../dtos/help-query.dto';

/**
 * Read-only Help Center API.
 *
 * Routes stay under the global JWT guard (no `@Public()`), so only authenticated users can read help
 * content — this "respects current authentication" and leaks nothing, while requiring no special
 * handling. Every response is derived from static content, so these endpoints cannot touch or change
 * any existing module's data.
 *
 *   GET /help/categories        -> all categories with articles
 *   GET /help/categories/:id    -> one category
 *   GET /help/articles?category -> flat article list (optionally scoped)
 *   GET /help/faqs?category     -> FAQs (optionally scoped)
 *   GET /help/search?q=         -> ranked search hits
 */
@Controller('help')
export class HelpController {
  constructor(private readonly helpService: HelpService) {}

  @Get('categories')
  getCategories() {
    return { success: true, data: this.helpService.getCategories() };
  }

  @Get('categories/:id')
  getCategory(@Param('id') id: string) {
    return { success: true, data: this.helpService.getCategory(id) };
  }

  @Get('articles')
  getArticles(@Query() query: HelpSearchQueryDto) {
    return { success: true, data: this.helpService.getArticles(query.category) };
  }

  @Get('faqs')
  getFaqs(@Query() query: HelpSearchQueryDto) {
    return { success: true, data: this.helpService.getFaqs(query.category) };
  }

  @Get('search')
  search(@Query() query: HelpSearchQueryDto) {
    return { success: true, data: this.helpService.search(query.q) };
  }
}

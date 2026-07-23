import { Test, TestingModule } from '@nestjs/testing';
import { HelpController } from './help.controller';
import { HelpService } from '../service/help.service';

/**
 * Controller tests verifying the HTTP surface wraps the service correctly and returns the
 * `{ success, data }` envelope used elsewhere in the project.
 */
describe('HelpController', () => {
  let controller: HelpController;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [HelpController],
      providers: [HelpService],
    }).compile();

    controller = module.get<HelpController>(HelpController);
  });

  it('is defined', () => {
    expect(controller).toBeDefined();
  });

  it('GET /help/categories returns all categories', () => {
    const res = controller.getCategories();
    expect(res.success).toBe(true);
    expect(res.data.length).toBe(6);
  });

  it('GET /help/categories/:id returns one category', () => {
    const res = controller.getCategory('reports');
    expect(res.success).toBe(true);
    expect(res.data.id).toBe('reports');
  });

  it('GET /help/articles?category scopes the list', () => {
    const res = controller.getArticles({ category: 'execution' });
    expect(res.success).toBe(true);
    expect(res.data.every((a) => a.id.startsWith('ex-'))).toBe(true);
  });

  it('GET /help/faqs?category filters faqs', () => {
    const res = controller.getFaqs({ category: 'Execution' });
    expect(res.data.every((f) => f.category === 'Execution')).toBe(true);
  });

  it('GET /help/search?q returns ranked hits', () => {
    const res = controller.search({ q: 'report' });
    expect(res.success).toBe(true);
    expect(res.data.length).toBeGreaterThan(0);
  });

  it('GET /help/search with no term returns an empty array', () => {
    expect(controller.search({}).data).toEqual([]);
  });
});

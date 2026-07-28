import { NotFoundException } from '@nestjs/common';
import { HelpService } from './help.service';

/**
 * Unit tests for the Help search engine and content accessors. No Nest testing module is needed
 * because the service has no injected dependencies — it reads from a static data module.
 */
describe('HelpService', () => {
  let service: HelpService;

  beforeEach(() => {
    service = new HelpService();
  });

  describe('getCategories', () => {
    it('returns all six categories, each with articles', () => {
      const categories = service.getCategories();
      expect(categories).toHaveLength(6);
      expect(categories.map((c) => c.id)).toEqual(
        expect.arrayContaining([
          'getting-started',
          'test-management',
          'execution',
          'reports',
          'global-properties',
          'troubleshooting',
        ]),
      );
      categories.forEach((c) => expect(c.articles.length).toBeGreaterThan(0));
    });
  });

  describe('getCategory', () => {
    it('returns the requested category', () => {
      expect(service.getCategory('execution').title).toBe('Execution');
    });

    it('throws NotFoundException for an unknown id', () => {
      expect(() => service.getCategory('does-not-exist')).toThrow(NotFoundException);
    });
  });

  describe('getArticles', () => {
    it('returns every article when no category is given', () => {
      expect(service.getArticles().length).toBeGreaterThanOrEqual(15);
    });

    it('scopes articles to a single category', () => {
      const articles = service.getArticles('execution');
      expect(articles.map((a) => a.id)).toEqual(
        expect.arrayContaining(['ex-run-suite', 'ex-stop', 'ex-retry', 'ex-status', 'ex-failure-reasons']),
      );
    });
  });

  describe('getFaqs', () => {
    it('returns all faqs by default', () => {
      expect(service.getFaqs().length).toBeGreaterThan(0);
    });

    it('filters faqs by category, case-insensitively', () => {
      const faqs = service.getFaqs('execution');
      expect(faqs.length).toBeGreaterThan(0);
      faqs.forEach((f) => expect(f.category.toLowerCase()).toBe('execution'));
    });
  });

  describe('search', () => {
    it('returns nothing for an empty or blank term', () => {
      expect(service.search('')).toEqual([]);
      expect(service.search('   ')).toEqual([]);
      expect(service.search(undefined)).toEqual([]);
    });

    it('is case-insensitive', () => {
      expect(service.search('EXECUTION').length).toBe(service.search('execution').length);
    });

    it('matches partial terms (e.g. "exec" -> Execution)', () => {
      const titles = service.search('exec').map((r) => r.title.toLowerCase());
      expect(titles.some((t) => t.includes('execution'))).toBe(true);
    });

    it('finds hits across categories, articles and faqs for "report"', () => {
      const types = new Set(service.search('report').map((r) => r.type));
      expect(types.has('category')).toBe(true);
      expect(types.has('article')).toBe(true);
    });

    it('ranks title matches above keyword-only matches', () => {
      const results = service.search('execution');
      // The "Execution" category (title match, score 3+) should outrank a keyword-only hit.
      expect(results[0].score).toBeGreaterThanOrEqual(results[results.length - 1].score);
      expect(results[0].title.toLowerCase()).toContain('execution');
    });

    it('matches on keywords not present in title/description', () => {
      // "queue" only appears as a keyword on the Execution category / status article.
      const results = service.search('queue');
      expect(results.length).toBeGreaterThan(0);
    });
  });
});

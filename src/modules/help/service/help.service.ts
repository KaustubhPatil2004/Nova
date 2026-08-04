import { Injectable, NotFoundException } from '@nestjs/common';
import { HELP_CATEGORIES, HELP_FAQS } from '../data/help-content';
import {
  HelpArticle,
  HelpCategory,
  HelpFaq,
  HelpSearchResult,
} from '../interfaces/help.interface';

/**
 * Serves Help Center content and runs a lightweight, dependency-free search over it.
 *
 * The service is intentionally read-only and stateless: content comes from a static data module, so
 * there is no database, no team/squad filtering and nothing to mutate. That keeps the Help module
 * fully isolated — it cannot affect (or be affected by) any existing module's data.
 */
@Injectable()
export class HelpService {
  private readonly categories: HelpCategory[] = HELP_CATEGORIES;
  private readonly faqs: HelpFaq[] = HELP_FAQS;

  /** All categories with their articles. */
  getCategories(): HelpCategory[] {
    return this.categories;
  }

  /** A single category by id, or 404. */
  getCategory(id: string): HelpCategory {
    const category = this.categories.find((c) => c.id === id);
    if (!category) {
      throw new NotFoundException(`Help category "${id}" not found`);
    }
    return category;
  }

  /** Flat list of every article across all categories (optionally scoped to one category). */
  getArticles(categoryId?: string): HelpArticle[] {
    const source = categoryId
      ? this.categories.filter((c) => c.id === categoryId)
      : this.categories;
    return source.flatMap((c) => c.articles);
  }

  /** FAQs, optionally filtered by category label. */
  getFaqs(category?: string): HelpFaq[] {
    if (!category) {
      return this.faqs;
    }
    const needle = category.toLowerCase();
    return this.faqs.filter((f) => f.category.toLowerCase() === needle);
  }

  /**
   * Case-insensitive, partial + keyword search across categories, articles and FAQs.
   *
   * Scoring is deliberately simple and predictable: a title hit outranks a description hit, which
   * outranks a keyword hit. An empty/blank term returns nothing (the UI shows the home screen).
   */
  search(term?: string): HelpSearchResult[] {
    const q = (term ?? '').trim().toLowerCase();
    if (!q) {
      return [];
    }

    const results: HelpSearchResult[] = [];

    for (const category of this.categories) {
      const catScore = this.scoreEntry(q, category.title, category.description, category.keywords);
      if (catScore > 0) {
        results.push({
          type: 'category',
          id: category.id,
          title: category.title,
          description: category.description,
          categoryId: category.id,
          score: catScore,
        });
      }

      for (const article of category.articles) {
        const artScore = this.scoreEntry(q, article.title, article.description, article.keywords);
        if (artScore > 0) {
          results.push({
            type: 'article',
            id: article.id,
            title: article.title,
            description: article.description,
            categoryId: category.id,
            score: artScore,
          });
        }
      }
    }

    for (const faq of this.faqs) {
      const faqScore = this.scoreEntry(q, faq.question, faq.answer, faq.keywords);
      if (faqScore > 0) {
        results.push({
          type: 'faq',
          id: faq.id,
          title: faq.question,
          description: faq.answer,
          categoryId: faq.category,
          score: faqScore,
        });
      }
    }

    return results.sort((a, b) => b.score - a.score);
  }

  /**
   * Weighted match: title (3) > description (2) > any keyword (1). Uses substring matching so partial
   * terms like "exec" match "Execution".
   */
  private scoreEntry(q: string, title: string, description: string, keywords: string[]): number {
    let score = 0;
    if (title.toLowerCase().includes(q)) score += 3;
    if (description.toLowerCase().includes(q)) score += 2;
    if (keywords.some((k) => k.toLowerCase().includes(q))) score += 1;
    return score;
  }
}

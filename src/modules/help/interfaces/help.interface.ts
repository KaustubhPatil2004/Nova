/**
 * Type contracts for the Help Center content.
 *
 * These interfaces describe the *shape* of the help data source only. Content itself lives in
 * `../data/help-content.ts` so it can be edited without touching the service/controller — the same
 * separation the frontend follows with its JSON files. Nothing here depends on Nest, Mongo or any
 * request context, which keeps the Help module fully decoupled from the rest of the platform.
 */

/** An embedded video attached to an article (YouTube, per the spec). */
export interface HelpVideo {
  title: string;
  description: string;
  youtubeUrl: string;
  thumbnail: string;
  /** Human-readable length, e.g. "4:12". */
  duration: string;
}

/** One block of an article. `image` is an optional illustrative asset path/URL. */
export interface HelpSection {
  heading: string;
  body: string;
  image?: string;
}

/** A single help article that lives under a category. */
export interface HelpArticle {
  id: string;
  title: string;
  description: string;
  /** Extra search terms beyond title/description, powering keyword matching. */
  keywords: string[];
  sections: HelpSection[];
  video?: HelpVideo;
}

/** A top-level help category (the cards shown on the Help Center home screen). */
export interface HelpCategory {
  id: string;
  title: string;
  description: string;
  /** Icon key resolved to an MUI icon on the frontend; kept as a string so the API stays UI-agnostic. */
  icon: string;
  keywords: string[];
  /**
   * App routes this category is contextually relevant to. Used to highlight the right card and show
   * the "You are currently on X" banner. Empty means the category isn't tied to a specific screen.
   */
  routes: string[];
  articles: HelpArticle[];
}

/** An accordion FAQ entry. */
export interface HelpFaq {
  id: string;
  category: string;
  question: string;
  answer: string;
  keywords: string[];
}

/** A flattened search hit spanning categories, articles and FAQs. */
export interface HelpSearchResult {
  type: 'category' | 'article' | 'faq';
  id: string;
  title: string;
  description: string;
  /** Parent category id for articles/faqs; equals `id` for categories. */
  categoryId: string;
  /** Higher is a better match; used to order results. */
  score: number;
}

import { Injectable } from '@nestjs/common';
import { chromium, Browser, BrowserContext, Page } from 'playwright';

export interface BrowserSessionConfig {
  url: string;
  width: number;
  height: number;
}

@Injectable()
export class PlaywrightService {
  private browser: Browser | null = null;
  private context: BrowserContext | null = null;

  async createBrowserSession(config: BrowserSessionConfig): Promise<Page> {
    const { url, width, height } = config;

    // Launch browser if not already running
    if (!this.browser) {
      this.browser = await chromium.launch({ headless: false });
    }

    // Create new context
    this.context = await this.browser.newContext({
      viewport: { width, height },
      deviceScaleFactor: 1,
    });

    // Create new page
    const page = await this.context.newPage();
    await page.goto(url);

    return page;
  }

  async closeBrowserSession(page: Page): Promise<void> {
    try {
      if (page && !page.isClosed()) {
        await page.close();
      }
      
      if (this.context) {
        await this.context.close();
        this.context = null;
      }
    } catch (error) {
      console.error('Error closing browser session:', error);
    }
  }

  async closeAllSessions(): Promise<void> {
    try {
      if (this.context) {
        await this.context.close();
        this.context = null;
      }

      if (this.browser) {
        await this.browser.close();
        this.browser = null;
      }
    } catch (error) {
      console.error('Error closing all browser sessions:', error);
    }
  }

  getBrowser(): Browser | null {
    return this.browser;
  }

  getContext(): BrowserContext | null {
    return this.context;
  }
}
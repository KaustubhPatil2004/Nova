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
  private contexts: Map<string, BrowserContext> = new Map();

  async createBrowserSession(config: BrowserSessionConfig): Promise<Page> {
    const { url, width, height } = config;

    // Launch browser if not already running
    if (!this.browser) {
      const isProduction = process.env.NODE_ENV === 'production';
      console.log('🔍 NODE_ENV:', process.env.NODE_ENV);
      console.log('🔍 Is Production:', isProduction);

      const launchOptions: any = {
        headless: true,
        args: ['--no-sandbox', '--disable-setuid-sandbox']
      };

      if (isProduction) {
        launchOptions.executablePath = '/usr/bin/chromium-browser';
        console.log('✅ Using system Chromium:', launchOptions.executablePath);
      } else {
        console.log('⚠️ Using Playwright Chromium (dev mode)');
      }

      try{
        this.browser = await chromium.launch(launchOptions);
      }catch (error : any){
        console.log("launchOptions Error:",error);
        throw error;
      }
    }

    // Create new isolated context for each session
    const context = await this.browser.newContext({
      viewport: { width, height },
      deviceScaleFactor: 1,
      // Each context is completely isolated
      userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/91.0.4472.124 Safari/537.36',
    });

    // Store context with unique identifier
    const contextId = `context_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
    this.contexts.set(contextId, context);

    // Create new page in this isolated context
    const page = await context.newPage();

    // Set page properties for tracking
    (page as any)._contextId = contextId;

    try {
      await page.goto(url);
    } catch (error : any) {
      console.error('Error navigating to URL:', error);
      await page.close();
      await context.close();
      this.contexts.delete(contextId);
      return Promise.reject('Failed to navigate to the specified URL.');
    }

    return page;
  }

  async closeBrowserSession(page: Page): Promise<void> {
    try {
      if (page && !page.isClosed()) {
        // Get the context ID from the page
        const contextId = (page as any)._contextId;

        // Close the page
        await page.close();

        // Close and remove the associated context
        if (contextId && this.contexts.has(contextId)) {
          const context = this.contexts.get(contextId);
          if (context) {
            await context.close();
            this.contexts.delete(contextId);
          }
        }
      }
    } catch (error : any) {
      console.error('Error closing browser session:', error);
    }
  }

  async closeAllSessions(): Promise<void> {
    try {
      // Close all contexts
      for (const [contextId, context] of this.contexts.entries()) {
        await context.close();
      }
      this.contexts.clear();

      // Close the browser
      if (this.browser) {
        await this.browser.close();
        this.browser = null;
      }
    } catch (error : any) {
      console.error('Error closing all browser sessions:', error);
    }
  }

  getBrowser(): Browser | null {
    return this.browser;
  }

  // Get active context count
  getActiveContextsCount(): number {
    return this.contexts.size;
  }

  // Get all context IDs
  getContextIds(): string[] {
    return Array.from(this.contexts.keys());
  }
}
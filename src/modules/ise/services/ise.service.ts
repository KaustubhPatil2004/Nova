import { Injectable, OnModuleDestroy } from '@nestjs/common';
import { PlaywrightService } from './playwright.service';
import { ScreenshotService } from './screenshot.service';
import { FileUploadService } from './file-upload.service';
import { BrowserSessionDto } from '../dtos/browser-session.dto';
import { StreamingSessionEntity } from '../entities/streaming-session.entity';
import { Locator, Page } from 'playwright';
import { locatorDetails } from '../../locators/schema/locators.schema';
import { LocatorService } from '../../locators/services/locator.service';
import { createBrowserBundle } from '../utils/browser-locator-logic';
import { JwtPayload } from 'src/auth/jwt-payload.interface';

interface LocatorSaveResult {
  saved: boolean;
  error?: string;
  cancelled?: boolean;
  data?: locatorDetails;
  message?: string;
}

export type PageEventCallback = (sessionId: string, eventType: 'pageOpened' | 'pageClosed', pageInfo: { pageId: string; url: string; pages: string[] }) => void;

// Internal callback for waiting on page additions
type PageAddedInternalCallback = (pageId: string) => void;

@Injectable()
export class IseService implements OnModuleDestroy {
  private userSessions: Map<string, StreamingSessionEntity> = new Map();
  private sessionTimeout = 30 * 60 * 1000; // 30 minutes
  private cleanupInterval: NodeJS.Timeout | null = null;
  private pageEventCallbacks: Map<string, PageEventCallback> = new Map();
  // Internal callbacks to notify when a page is added to session
  private pageAddedCallbacks: Map<string, PageAddedInternalCallback> = new Map();

  constructor(
    private readonly playwrightService: PlaywrightService,
    private readonly screenshotService: ScreenshotService,
    private readonly fileUploadService: FileUploadService,
    private readonly locatorService: LocatorService,
  ) {
    // Start cleanup timer
    this.startCleanupTimer();
  }

  registerPageEventCallback(sessionId: string, callback: PageEventCallback): void {
    this.pageEventCallbacks.set(sessionId, callback);
  }

  unregisterPageEventCallback(sessionId: string): void {
    this.pageEventCallbacks.delete(sessionId);
  }

  // Generate unique session ID for each user
  private generateSessionId(userId?: string): string {
    const timestamp = Date.now();
    const randomId = Math.random().toString(36).substr(2, 9);
    return userId ? `${userId}_${timestamp}_${randomId}` : `user_${timestamp}_${randomId}`;
  }

  private setupPageListeners(session: StreamingSessionEntity): void {
    const mainPage = session.pages[0]?.page;
    if (!mainPage) return;

    const context = mainPage.context();

    // Listen for new pages (popups, new tabs, etc.)
    context.on('page', (newPage: Page) => {
      console.log(`📄 New page opened in session: ${session.id}`);

      try {
        // Add page immediately with current URL (may be about:blank initially)
        const initialUrl = newPage.url();
        const pageInfo = session.addPage(newPage, initialUrl);

        console.log(`📄 Added new page immediately: ${pageInfo.pageId} with URL: ${initialUrl}`);

        // Setup close listener for the new page
        newPage.on('close', () => {
          this.handlePageClose(session, pageInfo.pageId);
        });

        // Notify internal callback FIRST (for click handler waiting)
        const internalCallback = this.pageAddedCallbacks.get(session.id);
        if (internalCallback) {
          console.log(`📄 Calling internal callback for session: ${session.id}`);
          internalCallback(pageInfo.pageId);
          this.pageAddedCallbacks.delete(session.id); // One-time callback
        }

        // Notify external callback (for gateway)
        const callback = this.pageEventCallbacks.get(session.id);
        if (callback) {
          callback(session.id, 'pageOpened', {
            pageId: pageInfo.pageId,
            url: initialUrl,
            pages: session.getPageIds(),
          });
        }

        // Update URL asynchronously after page loads (optional, for URL updates)
        newPage.waitForLoadState('domcontentloaded').then(() => {
          const loadedUrl = newPage.url();
          if (loadedUrl !== initialUrl) {
            pageInfo.url = loadedUrl;
            console.log(`📄 Page URL updated: ${pageInfo.pageId} -> ${loadedUrl}`);
          }
        }).catch(() => { });

      } catch (error: any) {
        console.error(`Error handling new page in session ${session.id}:`, error);
      }
    });

    // Setup close listener for the main page
    mainPage.on('close', () => {
      this.handlePageClose(session, session.pages[0]?.pageId);
    });
  }

  private handlePageClose(session: StreamingSessionEntity, pageId: string): void {
    console.log(`📄 Page closed: ${pageId} in session: ${session.id}`);

    // Check if page still exists in session (might have been removed already by closePage)
    const pageExists = session.pages.some(p => p.pageId === pageId);
    if (!pageExists) {
      console.log(`📄 Page ${pageId} already removed from session, skipping`);
      return;
    }

    const pageIndex = session.pages.findIndex(p => p.pageId === pageId);
    const noOfPages = session.pages.length;

    if (pageIndex === 0 || noOfPages === 1) {
      // Main page closed - session should end
      console.log(`📄 Main page closed, session will be terminated: ${session.id}`);
      return;
    }

    if (noOfPages > 1) {
      // If the closed page was active, switch to another page first
      const wasActive = session.getActivePageInfo()?.pageId === pageId;

      session.removePage(pageId);

      if (wasActive && session.pages.length > 0) {
        session.setActivePage(0); // Switch to main page
      }

      // Notify via callback
      const callback = this.pageEventCallbacks.get(session.id);
      if (callback) {
        callback(session.id, 'pageClosed', {
          pageId: pageId,
          url: '',
          pages: session.getPageIds(),
        });
      }
    }
  }

  // Create new user session with isolated page
  async createUserSession(userId?: string, sessionDto?: BrowserSessionDto): Promise<string> {
    const { url = 'https://qe3.bajajfinservhealth.in', width = 1280, height = 800, context = "", actionId = "" } = sessionDto || {};

    const sessionId = this.generateSessionId(userId);

    // Create new isolated page for this user
    const page = await this.playwrightService.createBrowserSession({
      url,
      width,
      height,
    }).catch((error) => {
      return Promise.reject(error);
    });

    // Create session entity for this specific user
    const session = new StreamingSessionEntity({
      id: sessionId,
      url,
      width,
      height,
      page,
      startTime: new Date(),
      status: 'active',
      context,
    });

    this.userSessions.set(sessionId, session);
    this.setupPageListeners(session);

    console.log(`Browser session created for user: ${sessionId} with viewport ${width}x${height}`);
    return sessionId;
  }

  // Get page instance for specific session
  getPageBySessionId(sessionId: string) {
    const session = this.userSessions.get(sessionId);
    if (session && session.status === 'active') {
      // Update last activity time
      session.startTime = new Date();
      return session.getActivePage();
    }
    return null;
  }

  getSessionPages(sessionId: string): { pageIds: string[]; activePageId: string | null } | null {
    const session = this.userSessions.get(sessionId);
    if (session && session.status === 'active') {
      const activePageInfo = session.getActivePageInfo();
      return {
        pageIds: session.getPageIds(),
        activePageId: activePageInfo?.pageId || null,
      };
    }
    return null;
  }

  switchToPage(sessionId: string, pageId: string): boolean {
    const session = this.userSessions.get(sessionId);
    if (session && session.status === 'active') {
      return session.setActivePageById(pageId);
    }
    return false;
  }
  getSession(sessionId: string): StreamingSessionEntity | null {
    return this.userSessions.get(sessionId) || null;
  }

  // Start browser session (legacy method - now creates session)
  async startBrowserSession(sessionDto: BrowserSessionDto): Promise<{ width: number; height: number; sessionId: string }> {
    const sessionId = await this.createUserSession(undefined, sessionDto).catch((error) => {
      throw new Error(`Failed to start browser session: ${error}`)
    });
    const { width = 1280, height = 800 } = sessionDto;
    return { width, height, sessionId };
  }

  // Close specific user session
  async closeUserSession(sessionId: string): Promise<void> {
    const session = this.userSessions.get(sessionId);
    if (session) {
      try {
        session.close(); // Mark as closed

        // Close all pages in the session
        for (const pageInfo of session.pages) {
          if (!pageInfo.page.isClosed()) {
            await this.playwrightService.closeBrowserSession(pageInfo.page);
          }
        }

        // Cleanup callbacks
        this.unregisterPageEventCallback(sessionId);
        this.pageAddedCallbacks.delete(sessionId);

        this.userSessions.delete(sessionId);
        console.log(`Session closed for user: ${sessionId}`);
      } catch (error: any) {
        console.error(`Error closing session ${sessionId}:`, error);
      }
    }
  }

  // Get session status with multi-user info
  getSessionStatus() {
    const activeSessions = Array.from(this.userSessions.values())
      .filter(session => session.status === 'active')
      .map(session => ({
        id: session.id,
        url: session.url,
        width: session.width,
        height: session.height,
        status: session.status,
        startTime: session.startTime,
        duration: session.getDuration(),
        pages: session.getPageIds(),
        activePageIndex: session.activePageIndex,
      }));

    return {
      totalSessions: this.userSessions.size,
      activeSessions: activeSessions.length,
      sessions: activeSessions,
    };
  }

  // Get all active sessions for a specific user (if userId is part of sessionId)
  getUserSessions(userId: string) {
    const userSessions = Array.from(this.userSessions.entries())
      .filter(([sessionId]) => sessionId.startsWith(userId))
      .map(([sessionId, session]) => ({
        sessionId,
        url: session.url,
        status: session.status,
        startTime: session.startTime,
        duration: session.getDuration(),
        pages: session.getPageIds(),
      }));

    return userSessions;
  }

  // Legacy method - now deprecated, use getPageBySessionId instead
  getCurrentPage() {
    console.warn('getCurrentPage() is deprecated. Use getPageBySessionId(sessionId) instead.');
    return null;
  }

  // Wait for a new page to be added to the session (with timeout)
  private waitForPageAdded(sessionId: string, timeoutMs: number = 1000): Promise<string | null> {
    return new Promise((resolve) => {
      const timeout = setTimeout(() => {
        this.pageAddedCallbacks.delete(sessionId);
        resolve(null);
      }, timeoutMs);

      this.pageAddedCallbacks.set(sessionId, (pageId: string) => {
        clearTimeout(timeout);
        resolve(pageId);
      });
    });
  }

  // Handle browser events for specific session
  async handleBrowserEvent(sessionId: string, eventData: any, jwtPayload: JwtPayload): Promise<any> {
    const page = this.getPageBySessionId(sessionId);
    if (!page) {
      console.warn(`No active page found for session: ${sessionId}`);
      return { type: "activePageNotFound", message: "No active page found for session" };
    }

    const session = this.userSessions.get(sessionId);
    if (!session) return { type: "activeSessionNotFound", message: "No active session found" };

    try {
      switch (eventData.type) {
        case 'click':
          const pageCountBefore = session.pages.length;

          // Setup the wait for page added BEFORE clicking
          const newPagePromise = this.waitForPageAdded(sessionId, 1000);

          // Perform the click
          await page.mouse.click(eventData.x, eventData.y);

          // Wait for potential new page to be added to session
          const newPageId = await newPagePromise;

          const newPageOpened = newPageId !== null;
          console.log(`📄 Click completed. New page opened: ${newPageOpened}, newPageId: ${newPageId}`);
          session.setActivePageById(newPageId || session.pages[0].pageId); // Switch to new page if opened

          return {
            type: 'clickComplete',
            pages: session.getPageIds(),
            activePageId: session.getActivePageInfo()?.pageId,
            newPageOpened: newPageOpened,
            newPageId: newPageId,
          };
        case 'mousemove':
          await page.mouse.move(eventData.x, eventData.y);
          break;
        case 'keydown':
          await this.handleKeyDownEvent(page, eventData);
          break;
        case 'scroll':
          await page.mouse.wheel(eventData.deltaX || 0, eventData.deltaY || 0);
          break;
        case 'navigateBack':
          await page.goBack();
          break;
        case 'drag':
          await page.mouse.move(eventData.startX, eventData.startY);
          await page.mouse.down();
          await page.mouse.move(eventData.x, eventData.y, { steps: 10 });
          await page.mouse.up();
          break;
        case 'canvasResize':
          await page.setViewportSize({ width: eventData.width, height: eventData.height });
          session.width = eventData.width;
          session.height = eventData.height;
          break;
        case 'refresh':
          await page.reload();
          break;
        case 'navigate':
          let targetUrl = (eventData.url || '').trim();
          // Normalize URL — add https:// if user pastes without protocol
          if (targetUrl && !targetUrl.startsWith('http://') && !targetUrl.startsWith('https://')) {
            targetUrl = 'https://' + targetUrl;
          }
          if (!targetUrl) {
            return { type: 'error', message: 'No URL provided' };
          }
          await page.goto(targetUrl, { waitUntil: 'domcontentloaded', timeout: 30000 });
          session.url = targetUrl;
          return {
            type: 'navigated',
            success: true,
            url: targetUrl,
            pages: session.getPageIds(),
            activePageId: session.getActivePageInfo()?.pageId,
          };
          // break;
        case 'switchPage':
          // Handle page switching
          if (eventData.pageId) {
            const switched = session.setActivePageById(eventData.pageId);
            return {
              type: 'pageSwitched',
              success: switched,
              pageId: eventData.pageId,
              pages: session.getPageIds(),
              activePageId: session.getActivePageInfo()?.pageId,
            };
          }
          break;
        case 'closePage':
          // Handle closing a specific page (not the main page)
          if (eventData.pageId && eventData.pageId !== session.pages[0]?.pageId) {
            const pageToClose = session.getPageById(eventData.pageId);
            const wasActive = session.getActivePageInfo()?.pageId === eventData.pageId;

            // Remove page from session FIRST (before closing)
            // This prevents handlePageClose from being triggered by the close event
            session.removePage(eventData.pageId);

            // If the closed page was active, switch to another page
            if (wasActive && session.pages.length > 0) {
              session.setActivePage(0); // Switch to main page
            }

            // Now close the actual page (this will trigger 'close' event but page is already removed)
            if (pageToClose && !pageToClose.isClosed()) {
              await pageToClose.close();
            }

            return {
              type: 'pageClosed',
              pageId: eventData.pageId,
              pages: session.getPageIds(),
              activePageId: session.getActivePageInfo()?.pageId,
            };
          }
          break;
        case 'inspectClick':
          const locatorSaveResult: LocatorSaveResult = await this.highlightElementAtCoordinates(page, eventData.x, eventData.y, session, jwtPayload);
          return locatorSaveResult.saved ? { type: "locatorSaved", message: "Locator Saved" } : { type: "locatorNotSaved", message: locatorSaveResult.message, error: locatorSaveResult.error };
          break;
        case 'rightClick':
          const locatorDetails: LocatorSaveResult = await this.highlightElementAtCoordinates(page, eventData.x, eventData.y, session, jwtPayload, true);
          const existingLocator = await this.locatorService.findLocatorByContextAndFingerprint(session.context, jwtPayload, locatorDetails.data?.fingerprint);
          console.log("Locator Details from right-click:", locatorDetails);
          return locatorDetails.saved ?
            { type: "locatorData", message: "Locator Saved", data: existingLocator || locatorDetails.data, isSaved: !!existingLocator }
            :
            { type: "locatorNotSaved", message: locatorDetails.message, error: locatorDetails.error };
      }
      return null;
    } catch (error: any) {
      console.error(`Error handling browser event for session ${sessionId}:`, error);
    }
  }

  updateActivePageForSession(sessionId: string, newPage: Page): void {
    const session = this.getSession(sessionId);
    if (!session) {
      console.warn(`Session ${sessionId} not found`);
      return;
    }

    // Check if this page already exists in the session
    const existingPageIndex = session.pages.findIndex(p => p.page === newPage);

    if (existingPageIndex || existingPageIndex !== -1) {
      // Page already tracked, just make it active
      session.setActivePage(existingPageIndex);
      console.log(`✅ Set existing page ${existingPageIndex} as active`);
    } else {
      // New page, add it to tracking
      const pageId = `page_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
      session.addPage(newPage, newPage.url())
      session.setActivePage(session.pages.length - 1);
      console.log(`✅ Added new page ${pageId} to session`);

      // Trigger page opened event
      const callback = this.pageEventCallbacks.get(sessionId);
      if (callback) {
        callback(sessionId, 'pageOpened', {
          pageId,
          url: newPage.url(),
          pages: session.pages.map(p => p.pageId),
        });
      }
    }
  }

  async handleKeyDownEvent(page: Page, eventData: any): Promise<void> {
    try {
      const locatorInput = page.locator('#locatorName');
      const isVisible = await locatorInput.isVisible().catch(() => false);

      if (isVisible) {
        const renameLocator = page.locator('#renameInputSection');
        if (await renameLocator.isVisible().catch(() => false))
          await this.checkAndUpdatePopupInput(page, renameLocator, eventData);
        else
          await this.checkAndUpdatePopupInput(page, locatorInput, eventData);
      } else {
        await page.keyboard.press(eventData.key);
      }

    } catch (error: any) {
      console.error("❌ Error:", error);
    }
  }

  async checkAndUpdatePopupInput(page: Page, locatorInput: Locator, eventData: any): Promise<void> {
    if (eventData.key.length === 1) {
      const existingText = await locatorInput.inputValue();
      const newText = `${existingText}${eventData.key}`;
      await locatorInput.fill(newText);
    }
    else {
      switch (eventData.key) {
        case 'Backspace':
          const currentValue = await locatorInput.inputValue();
          if (currentValue.length > 1) {
            await locatorInput.fill(currentValue.slice(0, -1));
          } else {
            await page.evaluate(() => {
              (document.getElementById('locatorName') as HTMLInputElement).value = '';
            });
          }
          break;

        case 'Space':
          const existingText = await locatorInput.inputValue();
          await locatorInput.fill(`${existingText} `);
          break;

        case 'Delete':
          await locatorInput.fill('');
          break;

        default:
          break;
      }
    }
  }

  // Cleanup inactive sessions
  async cleanupInactiveSessions(timeoutMinutes = 30): Promise<void> {
    const now = new Date();
    const inactiveSessions: string[] = [];

    for (const [sessionId, session] of this.userSessions.entries()) {
      if (session.status !== 'active') continue;

      const inactiveTime = now.getTime() - session.startTime.getTime();
      if (inactiveTime > timeoutMinutes * 60 * 1000) {
        inactiveSessions.push(sessionId);
      }
    }

    for (const sessionId of inactiveSessions) {
      console.log(`Cleaning up inactive session: ${sessionId}`);
      await this.closeUserSession(sessionId);
    }
  }

  // Start automatic cleanup timer
  private startCleanupTimer(): void {
    // Run cleanup every 10 minutes
    this.cleanupInterval = setInterval(async () => {
      try {
        await this.cleanupInactiveSessions();
      } catch (error: any) {
        console.error('Error during automatic cleanup:', error);
      }
    }, 10 * 60 * 1000); // 10 minutes
  }

  // Stop cleanup timer
  private stopCleanupTimer(): void {
    if (this.cleanupInterval) {
      clearInterval(this.cleanupInterval);
      this.cleanupInterval = null;
    }
  }

  async onModuleDestroy() {
    console.log('Cleaning up all user sessions...');

    // Stop cleanup timer
    this.stopCleanupTimer();

    // Cleanup all sessions on module destroy
    for (const [sessionId, session] of this.userSessions.entries()) {
      try {
        await this.playwrightService.closeBrowserSession(session.page);
      } catch (error: any) {
        console.error(`Error closing session ${sessionId}:`, error);
      }
    }
    this.userSessions.clear();
  }

  private async highlightElementAtCoordinates(page: Page, x: number, y: number, session: StreamingSessionEntity, jwtPayload: JwtPayload, isRightClick?: boolean): Promise<LocatorSaveResult> {
    try {
      // Get element information and highlight it
      const isFunctionExposed = await page.evaluate(() => {
        return typeof (window as any).saveLocator === 'function';
      });

      if (!isFunctionExposed) {
        await page.exposeFunction('saveLocator', async (locatorData: locatorDetails, replaceIfExists: boolean = false) => {
          console.log('Saving locator:', locatorData);
          try {
            if (!replaceIfExists) {
              const existingLocator = await this.locatorService.findLocatorsByContext(session.context, jwtPayload);
              console.log('Existing locator for context:', existingLocator);
              if (existingLocator) {
                const duplicateElementIndex = existingLocator.locators.findIndex(loc => loc.locatorName === locatorData.locatorName);
                console.log('Duplicate locator check:', duplicateElementIndex);
                if (duplicateElementIndex !== -1) {
                  return { success: false, message: 'Locator name already exists. Please use a different name.', isDuplicate: true };
                }
              }
            }
            await this.locatorService.addNewLocator(session.context, locatorData, jwtPayload);
            return { success: true, message: 'Locator saved successfully!' };
          } catch (error: any) {
            console.error('Error saving locator:', error);
            return { success: false, message: 'Failed to save locator: ' + error.message };
          }
        });
      }
      // Inject the comprehensive locator generation bundle
      const bundleCode = createBrowserBundle();
      const result = await page.evaluate<LocatorSaveResult, { x: number; y: number; isRightClick?: boolean }>(
        new Function('params', bundleCode) as any,
        { x, y, isRightClick }
      );
      console.log("Highlight result:", JSON.stringify(result));
      return result || { saved: false, message: "Failed to highlight element" };
    } catch (error: any) {
      console.error('Error highlighting element:', error);
      return { saved: false, error: error.message };
    }
  }
}

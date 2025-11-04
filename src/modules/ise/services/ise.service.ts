import { Injectable, OnModuleDestroy } from '@nestjs/common';
import { PlaywrightService } from './playwright.service';
import { ScreenshotService } from './screenshot.service';
import { FileUploadService } from './file-upload.service';
import { BrowserSessionDto } from '../dtos/browser-session.dto';
import { StreamingSessionEntity } from '../entities/streaming-session.entity';

@Injectable()
export class IseService implements OnModuleDestroy {
  private userSessions: Map<string, StreamingSessionEntity> = new Map();
  private sessionTimeout = 30 * 60 * 1000; // 30 minutes
  private cleanupInterval: NodeJS.Timeout | null = null;

  constructor(
    private readonly playwrightService: PlaywrightService,
    private readonly screenshotService: ScreenshotService,
    private readonly fileUploadService: FileUploadService,
  ) {
    // Start cleanup timer
    this.startCleanupTimer();
  }

  // Generate unique session ID for each user
  private generateSessionId(userId?: string): string {
    const timestamp = Date.now();
    const randomId = Math.random().toString(36).substr(2, 9);
    return userId ? `${userId}_${timestamp}_${randomId}` : `user_${timestamp}_${randomId}`;
  }

  // Create new user session with isolated page
  async createUserSession(userId?: string, sessionDto?: BrowserSessionDto): Promise<string> {
    const { url = 'https://qe3.bajajfinservhealth.in', width = 1280, height = 800 } = sessionDto || {};
    
    const sessionId = this.generateSessionId(userId);
    
    // Create new isolated page for this user
    const page = await this.playwrightService.createBrowserSession({
      url,
      width,
      height,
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
    });

    this.userSessions.set(sessionId, session);
    
    console.log(`Browser session created for user: ${sessionId} with viewport ${width}x${height}`);
    return sessionId;
  }

  // Get page instance for specific session
  getPageBySessionId(sessionId: string) {
    const session = this.userSessions.get(sessionId);
    if (session && session.status === 'active') {
      // Update last activity time
      session.startTime = new Date();
      return session.page;
    }
    return null;
  }

  // Start browser session (legacy method - now creates session)
  async startBrowserSession(sessionDto: BrowserSessionDto): Promise<{ width: number; height: number; sessionId: string }> {
    const sessionId = await this.createUserSession(undefined, sessionDto);
    const { width = 1280, height = 800 } = sessionDto;
    return { width, height, sessionId };
  }

  // Close specific user session
  async closeUserSession(sessionId: string): Promise<void> {
    const session = this.userSessions.get(sessionId);
    if (session) {
      try {
        session.close(); // Mark as closed
        await this.playwrightService.closeBrowserSession(session.page);
        this.userSessions.delete(sessionId);
        console.log(`Session closed for user: ${sessionId}`);
      } catch (error) {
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
      }));
    
    return userSessions;
  }

  // Legacy method - now deprecated, use getPageBySessionId instead
  getCurrentPage() {
    console.warn('getCurrentPage() is deprecated. Use getPageBySessionId(sessionId) instead.');
    return null;
  }

  // Handle browser events for specific session
  async handleBrowserEvent(sessionId: string, eventData: any): Promise<void> {
    const page = this.getPageBySessionId(sessionId);
    if (!page) {
      console.warn(`No active page found for session: ${sessionId}`);
      return;
    }

    const session = this.userSessions.get(sessionId);
    if (!session) return;

    try {
      switch (eventData.type) {
        case 'click':
          await page.mouse.click(eventData.x, eventData.y);
          break;
        case 'mousemove':
          await page.mouse.move(eventData.x, eventData.y);
          break;
        case 'keydown':
          await page.keyboard.press(eventData.key);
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
          await page.goto(eventData.url);
          session.url = eventData.url;
          break;
      }
    } catch (error) {
      console.error(`Error handling browser event for session ${sessionId}:`, error);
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
      } catch (error) {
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
      } catch (error) {
        console.error(`Error closing session ${sessionId}:`, error);
      }
    }
    this.userSessions.clear();
  }
}
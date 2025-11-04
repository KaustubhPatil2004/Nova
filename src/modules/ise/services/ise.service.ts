import { Injectable, OnModuleDestroy } from '@nestjs/common';
import { PlaywrightService } from './playwright.service';
import { ScreenshotService } from './screenshot.service';
import { FileUploadService } from './file-upload.service';
import { BrowserSessionDto } from '../dtos/browser-session.dto';
import { StreamingSessionEntity } from '../entities/streaming-session.entity';

@Injectable()
export class IseService implements OnModuleDestroy {
  private sessions: Map<string, StreamingSessionEntity> = new Map();
  private currentSession: StreamingSessionEntity | null = null;

  constructor(
    private readonly playwrightService: PlaywrightService,
    private readonly screenshotService: ScreenshotService,
    private readonly fileUploadService: FileUploadService,
  ) {}

  async startBrowserSession(sessionDto: BrowserSessionDto): Promise<{ width: number; height: number }> {
    const { url = 'https://qe3.bajajfinservhealth.in', width = 1280, height = 800 } = sessionDto;

    // Start browser session
    const page = await this.playwrightService.createBrowserSession({
      url,
      width,
      height,
    });

    // Create session entity
    this.currentSession = new StreamingSessionEntity({
      id: this.generateSessionId(),
      url,
      width,
      height,
      page,
      startTime: new Date(),
      status: 'active',
    });

    this.sessions.set(this.currentSession.id, this.currentSession);

    console.log(`Browser session started with viewport ${width}x${height}`);
    return { width, height };
  }

  async stopSession(): Promise<void> {
    if (this.currentSession) {
      await this.playwrightService.closeBrowserSession(this.currentSession.page);
      this.sessions.delete(this.currentSession.id);
      this.currentSession = null;
    }
  }

  getSessionStatus() {
    return {
      hasActiveSession: !!this.currentSession,
      sessionCount: this.sessions.size,
      currentSession: this.currentSession ? {
        id: this.currentSession.id,
        url: this.currentSession.url,
        width: this.currentSession.width,
        height: this.currentSession.height,
        status: this.currentSession.status,
        startTime: this.currentSession.startTime,
      } : null,
    };
  }

  getCurrentPage() {
    return this.currentSession?.page || null;
  }

  async handleBrowserEvent(eventData: any): Promise<void> {
    const page = this.getCurrentPage();
    if (!page) return;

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
        if (this.currentSession) {
          this.currentSession.width = eventData.width;
          this.currentSession.height = eventData.height;
        }
        break;
      case 'refresh':
        await page.reload();
        break;
    }
  }

  private generateSessionId(): string {
    return `session_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
  }

  async onModuleDestroy() {
    // Cleanup all sessions on module destroy
    for (const session of this.sessions.values()) {
      await this.playwrightService.closeBrowserSession(session.page);
    }
    this.sessions.clear();
  }
}
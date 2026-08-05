import { Injectable } from '@nestjs/common';
import { Page } from 'playwright';
import * as fs from 'fs';
import * as path from 'path';

export interface ScreenshotConfig {
  quality: number;
  frameRate: number;
  connectionQuality: 'good' | 'medium' | 'poor';
}

@Injectable()
export class ScreenshotService {
  private lastScreenshot: Buffer | null = null;
  // ScreenshotService is a singleton shared across every concurrent session, so this must be
  // scoped per-page (not a single shared boolean) — otherwise one session's in-flight or slow
  // capture silently blocks every other session's frames from being captured, with no error.
  private screenshotsInProgress = new WeakSet<Page>();

  async captureScreenshot(
    page: Page,
    config: ScreenshotConfig,
  ): Promise<Buffer | null> {
    if (!page || this.screenshotsInProgress.has(page)) return null;

    this.screenshotsInProgress.add(page);
    try {
      const startTime = Date.now();

      // Determine quality based on connection
      let screenshotQuality = config.quality;

      if (config.connectionQuality === 'poor') {
        screenshotQuality = Math.max(25, config.quality - 30);
      } else if (config.connectionQuality === 'medium') {
        screenshotQuality = Math.max(40, config.quality - 15);
      }

      const buffer = await page.screenshot({
        type: 'jpeg',
        quality: screenshotQuality,
      });

      const captureTime = Date.now() - startTime;
      this.lastScreenshot = buffer;

      return buffer;
    } catch (error : any) {
      console.error('Screenshot error:', error);
      return null;
    } finally {
      this.screenshotsInProgress.delete(page);
    }
  }

  async saveScreenshot(
    page: Page,
    filename?: string,
    fullPage = true,
  ): Promise<string> {
    const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
    const finalFilename = filename || `screenshot-${timestamp}.png`;
    const tempDir = './temp';
    const filePath = path.join(tempDir, finalFilename);

    // Ensure temp directory exists
    if (!fs.existsSync(tempDir)) {
      fs.mkdirSync(tempDir, { recursive: true });
    }

    await page.screenshot({
      path: filePath,
      fullPage,
      type: 'png',
    });

    return finalFilename;
  }

  getLastScreenshot(): Buffer | null {
    return this.lastScreenshot;
  }

  calculateOptimalSettings(captureTime: number, currentConfig: ScreenshotConfig): {
    quality: number;
    frameRate: number;
    connectionQuality: 'good' | 'medium' | 'poor';
    consecutiveSlowFrames: number;
  } {
    let { quality, frameRate, connectionQuality } = currentConfig;
    let consecutiveSlowFrames = 0;

    // Adaptive quality and frame rate based on performance
    if (captureTime > 150) {
      consecutiveSlowFrames++;
      quality = Math.max(30, quality - 10);
      frameRate = Math.max(6, frameRate - 2);

      if (consecutiveSlowFrames > 3) {
        connectionQuality = 'poor';
      }
    } else if (captureTime > 100) {
      consecutiveSlowFrames++;
      quality = Math.max(40, quality - 5);
      frameRate = Math.max(8, frameRate - 1);

      if (consecutiveSlowFrames > 5) {
        connectionQuality = 'medium';
      }
    } else if (captureTime < 50) {
      consecutiveSlowFrames = Math.max(0, consecutiveSlowFrames - 1);
      if (consecutiveSlowFrames === 0) {
        quality = Math.min(85, quality + 3);
        frameRate = Math.min(20, frameRate + 0.5);
        connectionQuality = 'good';
      }
    }

    return { quality, frameRate, connectionQuality, consecutiveSlowFrames };
  }
}
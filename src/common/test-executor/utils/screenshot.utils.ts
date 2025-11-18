import type { Page } from "playwright";

export class ScreenshotUtils{
    async takeScreenshot(page:Page, executionId: string, stepOrder: number, isFullPage: boolean=true): Promise<string> {
        const screenshotPath = `screenshots/${executionId}_step${stepOrder}.png`;
        await page.screenshot({ path: screenshotPath, fullPage: isFullPage });
        return screenshotPath;
    }
    async getScreenshotAsBase64(page:Page, executionId: string, stepOrder: number, isFullPage: boolean=true): Promise<string> {
        const screenshotBuffer = await page.screenshot({ fullPage: isFullPage });
        return screenshotBuffer.toString('base64');
    }
}
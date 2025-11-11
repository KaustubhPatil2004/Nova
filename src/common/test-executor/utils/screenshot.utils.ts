import type { Page } from "playwright";

export class ScreenshotUtils{
    async takeScreenshot(page:Page, executionId: string, stepOrder: number): Promise<string> {
        const screenshotPath = `screenshots/${executionId}_step${stepOrder}.png`;
        await page.screenshot({ path: screenshotPath, fullPage: true });
        return screenshotPath;
    }
}
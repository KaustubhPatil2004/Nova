import type { Page } from "playwright";

export class WaitUtils{
    async waitForElement(page:Page,selector: string, timeout: number=5000): Promise<void> {
        await page.waitForSelector(selector, { timeout });
    }

    async waitForDuration(page:Page, duration: number): Promise<void> {
        await page.waitForTimeout(duration);
    }

    async waitForApiResponse(page:Page, apiEndPoint: string): Promise<void> {
        await page.waitForResponse(response => response.url().includes(apiEndPoint) && response.status() === 200);
    }

    async waitForPageLoad(page:Page, timeout: number=30000): Promise<void> {
        await page.waitForLoadState('load', { timeout });
    }

    async waitForNetworkIdle(page:Page, timeout: number=30000): Promise<void> {
        await page.waitForLoadState('networkidle', { timeout });
    }
}
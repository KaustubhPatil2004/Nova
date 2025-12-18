import type { Page } from "playwright";

export class WaitUtils {
    async waitForElement(page: Page, selector: string, timeout: number = 5000): Promise<void> {
        await page.waitForSelector(selector, { timeout });
    }

    async waitForDuration(page: Page, duration: number): Promise<void> {
        await page.waitForTimeout(duration);
    }

    async waitForApiResponse(page: Page, apiEndPoint: string): Promise<any> {
        try {
            const response = await page.waitForResponse(response => response.url().includes(apiEndPoint));
            const responseObject = await response.json() || await response.text();

            return {
                headers: response.headers(),
                status: response.status(),
                data: responseObject,
                success: response.ok(),
                statusText: response.statusText(),
                error: undefined 
            };
        } catch (error) {
            throw new Error(`API response for endpoint ${apiEndPoint} not received within the default timeout.`);
        }
    }

    async waitForPageLoad(page: Page, timeout: number = 30000): Promise<void> {
        await page.waitForLoadState('load', { timeout });
    }

    async waitForNetworkIdle(page: Page, timeout: number = 30000): Promise<void> {
        await page.waitForLoadState('networkidle', { timeout });
    }
}
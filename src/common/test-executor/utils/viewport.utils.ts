import type { Page } from "playwright";

export class ViewportUtils {

    async setViewport(page: Page, width: number, height: number): Promise<void> {
        await page.setViewportSize({ width, height });
    }
}

import {expect} from 'playwright/test';
import type { Page } from "playwright";

export class AssertionUtils{
    async assertVisible(page:Page, selector: string): Promise<void> {
        await expect(page.locator(selector)).toBeVisible();
    }

    async assertText(page:Page, selector: string, text: string): Promise<void> {
        await expect(page.locator(selector)).toHaveText(text);
    }

    async assertURL(page:Page, url: string): Promise<void> {
        await expect(page).toHaveURL(url);
    }

    async assertTitle(page:Page, title: string): Promise<void> {
        await expect(page).toHaveTitle(title);
    }
}
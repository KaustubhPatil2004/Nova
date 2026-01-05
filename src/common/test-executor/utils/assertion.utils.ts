import { expect } from 'playwright/test';
import type { Page } from "playwright";
import { CommonUtils } from './common.utils';
import { IframeInfo } from './action.utils';

export class AssertionUtils {
    async assertVisible(page: Page, selector: string,type: string, iframeDetails?: IframeInfo): Promise<void> {
        const frame = await CommonUtils.getFrameForSelector(page, selector, iframeDetails);
        const loc = await CommonUtils.getLocatorFromPageOrFrame(frame, selector);
        await expect(loc).toBeVisible();
    }

    async assertText(page: Page, selector: string, type: string, iframeDetails: IframeInfo, text: string): Promise<void> {
        const frame = await CommonUtils.getFrameForSelector(page, selector, iframeDetails);
        const loc = await CommonUtils.getLocatorFromPageOrFrame(frame, selector);
        await expect(loc).toHaveText(text);
    }

    async assertURL(page:Page, url: string): Promise<void> {
        await expect(page).toHaveURL(url);
    }

    async assertTitle(page:Page, title: string): Promise<void> {
        await expect(page).toHaveTitle(title);
    }

    async assertIsEnabled(page: Page, selector: string, type: string, iframeDetails?: IframeInfo): Promise<void> {
        const frame = await CommonUtils.getFrameForSelector(page, selector, iframeDetails);
        const loc = await CommonUtils.getLocatorFromPageOrFrame(frame, selector);
        await expect(loc).toBeEnabled();
    }
}
import { expect } from 'playwright/test';
import type { Frame, Page } from "playwright";
import { CommonUtils, ElementFingerprint } from './common.utils';
import { IframeInfo } from './action.utils';

export class ElementNotInDomError extends Error {
    constructor(message: string) {
        super(message);
        this.name = 'ElementNotInDomError';
    }
}

export class AssertionUtils {
    async assertVisible(page: Page, selector: string, type: string, iframeDetails?: IframeInfo): Promise<void> {
        const frame = await CommonUtils.getFrameForSelector(page, selector, iframeDetails);
        const loc = await CommonUtils.getLocatorFromPageOrFrame(frame, selector);
        await expect(loc).toBeVisible();
    }

    async assertInvisible(page: Page, selector: string, type: string, iframeDetails?: IframeInfo): Promise<void> {
        let frame:Page|Frame;
        try {
            frame = await CommonUtils.getFrameForSelector(page, selector, iframeDetails);
        } catch (error : any) {
            // Element not found = invisible = PASS
            throw new ElementNotInDomError(`Element not found: ${selector}`);
        }
        const loc = await CommonUtils.getLocatorFromPageOrFrame(frame, selector);
        // Check if element exists in DOM
        const count = await loc.count();
        if (count === 0) {
            throw new ElementNotInDomError(`Element not in DOM: ${selector}`);
        }
        // Only this line can throw an error that fails the test
        await expect(loc).toBeHidden();
    }

    async assertText(page: Page, selector: string, type: string, iframeDetails: IframeInfo, fingerprint:ElementFingerprint, text: string): Promise<void> {
        const frame = await CommonUtils.getFrameForSelector(page, selector, iframeDetails,fingerprint);
        const locator = await CommonUtils.getLocatorFromPageOrFrame(frame, selector);
        const tagName = await locator.evaluate((el: HTMLElement) => el.tagName.toLowerCase());

        if (tagName === 'input' || tagName === 'textarea') {
            // For input/textarea, check the value attribute
            await expect(locator).toHaveValue(text, { timeout: 5000 });
        } else if (tagName === 'select') {
            // For select, check selected option text
             await expect.poll(async () => {
                return await locator.evaluate((el: HTMLSelectElement) => {
                    const option = el.options[el.selectedIndex];
                    return option ? option.text.trim() : '';
                });
            }, { timeout: 5000 }).toBe(text);
        } else {
            // For other elements (div, span, p, etc.), check text content
            await expect(locator).toHaveText(text, { timeout: 5000 });
        }
    }

    async assertURL(page: Page, url: string): Promise<void> {
        await expect(page).toHaveURL(url);
    }

    async assertTitle(page: Page, title: string): Promise<void> {
        await expect(page).toHaveTitle(title);
    }

    async assertIsEnabled(page: Page, selector: string, type: string, iframeDetails?: IframeInfo): Promise<void> {
        const frame = await CommonUtils.getFrameForSelector(page, selector, iframeDetails);
        const loc = await CommonUtils.getLocatorFromPageOrFrame(frame, selector);
        await expect(loc).toBeEnabled();
    }
}
import type { Page } from "playwright";
import { clickOptions } from "../interfaces/action.interface";
import { CommonUtils } from "./common.utils";

export interface IframeInfo {
    isFromIframe?: boolean;
    iframeId?: string;
    iframeSrc?: string;
    iframeName?: string;
}

export class ActionUtils {
    async click(page: Page, selector: string, type: string, iframeDetails: IframeInfo, options: clickOptions = { force: false, timeout: 3000 }): Promise<void> {
        const frame = await CommonUtils.getFrameForSelector(page, selector, iframeDetails);
        const loc = frame.locator(selector);

        await loc.waitFor({ state: "attached", timeout: options.timeout });
        await loc.waitFor({ state: "visible", timeout: options.timeout });

        await loc.scrollIntoViewIfNeeded();
        await loc.click({ force: options.force });
    }

    async doubleClick(page: Page, selector: string, type: string, iframeDetails: IframeInfo, options: clickOptions = { force: false, timeout: 3000 }): Promise<void> {
        const frame = await CommonUtils.getFrameForSelector(page, selector, iframeDetails);
        const loc = frame.locator(selector);

        await loc.waitFor({ state: "attached", timeout: options.timeout });
        await loc.waitFor({ state: "visible", timeout: options.timeout });

        await loc.scrollIntoViewIfNeeded();
        await loc.dblclick({ force: options.force });
    }

    async hover(page: Page, selector: string, type: string, iframeDetails: IframeInfo, options: clickOptions = { force: false, timeout: 3000 }): Promise<void> {
        const frame = await CommonUtils.getFrameForSelector(page, selector, iframeDetails);
        const loc = frame.locator(selector);

        await loc.waitFor({ state: "attached", timeout: options.timeout });
        await loc.waitFor({ state: "visible", timeout: options.timeout });

        await loc.scrollIntoViewIfNeeded();
        await loc.hover();
    }

    // KEYS DO NOT REQUIRE VISIBLE
    async pressKey(page: Page, selector: string, type: string, iframeDetails: IframeInfo, key: string, options: clickOptions = { force: false, timeout: 3000 }): Promise<void> {
        const frame = await CommonUtils.getFrameForSelector(page, selector, iframeDetails);
        const loc = frame.locator(selector);

        await loc.waitFor({ state: "attached", timeout: options.timeout });
        await loc.press(key);
    }

    // FILL requires visible in most UIs
    async fill(page: Page, selector: string, type: string, iframeDetails: IframeInfo, value: string, options: clickOptions = { force: false, timeout: 3000 }): Promise<void> {
        const frame = await CommonUtils.getFrameForSelector(page, selector, iframeDetails);
        const loc = frame.locator(selector);

        await loc.waitFor({ state: "attached", timeout: options.timeout });
        await loc.waitFor({ state: "visible", timeout: options.timeout });

        await loc.fill(value);
    }

    async selectOption(page: Page, selector: string, type: string, iframeDetails: IframeInfo, value: string | string[], options: clickOptions = { force: false, timeout: 3000 }): Promise<void> {
        const frame = await CommonUtils.getFrameForSelector(page, selector, iframeDetails);
        const loc = frame.locator(selector);

        await loc.waitFor({ state: "attached", timeout: options.timeout });
        await loc.selectOption(value);
    }

    async check(page: Page, selector: string, type: string, iframeDetails: IframeInfo, options: clickOptions = { force: false, timeout: 3000 }): Promise<void> {
        const frame = await CommonUtils.getFrameForSelector(page, selector, iframeDetails);
        const loc = frame.locator(selector);

        await loc.waitFor({ state: "attached", timeout: options.timeout });
        await loc.check();
    }

    async uncheck(page: Page, selector: string, type: string, iframeDetails: IframeInfo, options: clickOptions = { force: false, timeout: 3000 }): Promise<void> {
        const frame = await CommonUtils.getFrameForSelector(page, selector, iframeDetails);
        const loc = frame.locator(selector);

        await loc.waitFor({ state: "attached", timeout: options.timeout });
        await loc.uncheck();
    }

    async getText(page: Page, selector: string, type: string, iframeDetails: IframeInfo, options: clickOptions = { force: false, timeout: 3000 }): Promise<string> {
        if (type === "pw-chain") {
            const text = await eval(`page.${selector}`).innerText();
            console.log("Extracted text using pw-chain:", text);
            return text;
        } else {
            const frame = await CommonUtils.getFrameForSelector(page, selector, iframeDetails);
            const loc = frame.locator(selector);
            await loc.waitFor({ state: "attached", timeout: options.timeout });
            await loc.waitFor({ state: "visible", timeout: options.timeout });
            const text = await loc.innerText();
            console.log("Extracted text:", text);
            return text;
        }
    }

}
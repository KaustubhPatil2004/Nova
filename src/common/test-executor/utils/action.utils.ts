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
        await loc.click({ force: options.force, timeout: options.timeout });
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
            const locator = frame.locator(selector);

            await locator.waitFor({ state: "attached", timeout: options.timeout });
            await locator.waitFor({ state: "visible", timeout: options.timeout });

            // Get the element's tag name to determine extraction method
            const tagName = await locator.evaluate((el) => el.tagName.toLowerCase());

            let text: string = '';

            try {
                switch (tagName) {
                    case 'input':
                        // For input elements, check the type
                        const inputType = await locator.getAttribute('type') || 'text';
                        if (['text', 'email', 'password', 'number', 'tel', 'url', 'search'].includes(inputType)) {
                            text = await locator.inputValue();
                        } else if (inputType === 'checkbox' || inputType === 'radio') {
                            const isChecked = await locator.isChecked();
                            text = isChecked ? 'checked' : 'unchecked';
                        } else {
                            // For other input types, try to get value attribute
                            text = (await locator.getAttribute('value')) || '';
                        }
                        break;

                    case 'textarea':
                        text = await locator.inputValue();
                        break;

                    case 'select':
                        // For select elements, get the selected option's text
                        text = await locator.evaluate((select: HTMLSelectElement) => {
                            const selectedOption = select.options[select.selectedIndex];
                            return selectedOption ? selectedOption.text : '';
                        });
                        break;

                    case 'img':
                        // For images, return alt text or src
                        text = (await locator.getAttribute('alt')) || (await locator.getAttribute('src')) || '';
                        break;

                    default:
                        // For all other elements (div, span, p, etc.), use innerText
                        // Try innerText first, fallback to textContent if empty
                        text = await locator.innerText();
                        if (!text.trim()) {
                            text = await locator.textContent() || '';
                        }
                        break;
                }
            } catch (error) {
                console.warn(`Primary text extraction failed for ${tagName}, trying fallback methods:`, error.message);

                // Fallback methods in order of preference
                try {
                    text = await locator.inputValue();
                } catch {
                    try {
                        text = await locator.innerText();
                    } catch {
                        try {
                            text = await locator.textContent() || '';
                        } catch {
                            try {
                                text = (await locator.getAttribute('value')) || '';
                            } catch {
                                console.error(`All text extraction methods failed for selector: ${selector}`);
                                text = '';
                            }
                        }
                    }
                }
            }

            console.log(`Extracted text from ${tagName}:`, text);
            return text.trim();
        }
    }

    async isSelected(page: Page, selector: string, type: string, iframeDetails: IframeInfo, options: clickOptions = { force: false, timeout: 3000 }): Promise<boolean> {
        const frame = await CommonUtils.getFrameForSelector(page, selector, iframeDetails);
        const loc = frame.locator(selector);
        await loc.waitFor({ state: "attached", timeout: options.timeout });
        return await loc.isChecked();
    }

    async getAttributes(page: Page, selector: string, type: string, iframeDetails: IframeInfo, options: clickOptions = { force: false, timeout: 3000 }): Promise<{ [key: string]: string | null }> {
        const frame = await CommonUtils.getFrameForSelector(page, selector, iframeDetails);
        const loc = frame.locator(selector);
        await loc.waitFor({ state: "attached", timeout: options.timeout });
        const attributes = await loc.evaluate((element) => {
            const attrs: { [key: string]: string | null } = {};
            for (let attr of element.attributes) {
                attrs[attr.name] = attr.value;
            }
            return attrs;
        });
        return attributes;
    }

}
import type { Page } from "playwright";
import { clickOptions } from "../interfaces/action.interface";

export class ActionUtils{
    async click(page:Page,selector: string, options: clickOptions={force:true, timeout:3000}): Promise<void> {
        await page.click(selector, options);
    }

    async doubleClick(page:Page, selector: string, options: clickOptions={force:true, timeout:3000}): Promise<void> {
        await page.dblclick(selector, options);
    }

    async hover(page:Page, selector: string, options: clickOptions={force:true, timeout:3000}): Promise<void> {
        await page.hover(selector, options);
    }

    // Single key press -> 'A', 'Enter', 'ArrowDown'
    // Combination key press -> 'Control+A', 'Shift+Enter'
    async pressKey(page:Page, selector: string, key: string, options: clickOptions={force:true, timeout:3000}): Promise<void> {
        await page.press(selector, key, options);
    }

    async fill(page:Page, selector: string, value: string, options: clickOptions={force:true, timeout:3000}): Promise<void> {
        await page.fill(selector, value, options);
    }

    async selectOption(page:Page, selector: string, value: string | string[], options: clickOptions={force:true, timeout:3000}): Promise<void> {
        await page.selectOption(selector, value, options);
    }

    async check(page:Page, selector: string, options: clickOptions={force:true, timeout:3000}): Promise<void> {
        await page.check(selector, options);
    }

    async uncheck(page:Page, selector: string, options: clickOptions={force:true, timeout:3000}): Promise<void> {
        await page.uncheck(selector, options);
    }
}
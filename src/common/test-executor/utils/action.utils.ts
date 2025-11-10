import { Injectable } from "@nestjs/common";
import type { Page } from "playwright";
import { clickOptions } from "../interfaces/action.interface";

// @Injectable()
export class ActionUtils{
    async click(page:Page,selector: string, options: clickOptions={force:true, timeout:3000}): Promise<void> {
        await page.click(selector, options);
    }

    async fill(page:Page, selector: string, value: string, options: clickOptions={force:true, timeout:3000}): Promise<void> {
        await page.fill(selector, value, options);
    }
}
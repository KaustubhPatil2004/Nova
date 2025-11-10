import { Injectable } from "@nestjs/common";
import type { Page } from "playwright";
import { clickOptions } from "../interfaces/action.interface";

@Injectable()
export class ActionUtils{
    constructor(private readonly page:Page){}

    async click(selector: string, options: clickOptions={force:true, timeout:3000}): Promise<void> {
        await this.page.click(selector, options);
    }
}
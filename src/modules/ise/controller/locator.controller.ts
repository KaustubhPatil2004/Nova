import { Controller, Get, Query } from "@nestjs/common";
import { LocatorService } from "../services/locator.service";
import { LocatorDocument } from "../schema/locators.schema";

@Controller("locator")
export class LocatorController {
    constructor(private readonly locatorService: LocatorService) { }
    
    @Get()
    async getLocatorsByContext(@Query('context') context: string):Promise<any> {
        const locators: LocatorDocument | null = await this.locatorService.findLocatorsByContext(context);
        return {
            success: true,
            data: locators,
            message: locators ? 'Locators found successfully' : 'No locators found for the given context'
        };
    }
}
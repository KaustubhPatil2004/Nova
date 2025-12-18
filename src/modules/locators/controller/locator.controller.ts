import { Controller, Get, Query } from "@nestjs/common";
import { ApiTags, ApiOperation, ApiResponse, ApiQuery } from "@nestjs/swagger";
import { LocatorService } from "../services/locator.service";
import { LocatorDocument } from "../schema/locators.schema";

@ApiTags('locators')
@Controller("locator")
export class LocatorController {
    constructor(private readonly locatorService: LocatorService) { }
    
    @Get()
    @ApiOperation({ summary: 'Get locators by context', description: 'Retrieves all locators for a specific context' })
    @ApiQuery({ name: 'context', description: 'Context name to filter locators', example: 'login-page' })
    @ApiResponse({ status: 200, description: 'Locators retrieved successfully', schema: { example: { success: true, data: {}, message: 'Locators found successfully' } } })
    async getLocatorsByContext(@Query('context') context: string):Promise<any> {
        const locators: LocatorDocument | null = await this.locatorService.findLocatorsByContext(context);
        return {
            success: true,
            data: locators,
            message: locators ? 'Locators found successfully' : 'No locators found for the given context'
        };
    }
}
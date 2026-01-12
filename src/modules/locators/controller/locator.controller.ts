import { Body, Controller, Delete, Get, Put, Query } from "@nestjs/common";
import { ApiTags, ApiOperation, ApiResponse, ApiQuery } from "@nestjs/swagger";
import { LocatorService } from "../services/locator.service";
import { type locatorDetails, LocatorDocument } from "../schema/locators.schema";

@ApiTags('locators')
@Controller("locator")
export class LocatorController {
    constructor(private readonly locatorService: LocatorService) { }

    @Get()
    @ApiOperation({ summary: 'Get locators by context', description: 'Retrieves all locators for a specific context' })
    @ApiQuery({ name: 'context', description: 'Context name to filter locators', example: 'login-page' })
    @ApiResponse({ status: 200, description: 'Locators retrieved successfully', schema: { example: { success: true, data: {}, message: 'Locators found successfully' } } })
    async getLocatorsByContext(@Query('context') context: string): Promise<any> {
        const locators: LocatorDocument | null = await this.locatorService.findLocatorsByContext(context);
        return {
            success: true,
            data: locators,
            message: locators ? 'Locators found successfully' : 'No locators found for the given context'
        };
    }

    @Put()
    @ApiOperation({ summary: 'Update locators by context', description: 'Updates locators for a specific context' })
    @ApiResponse({ status: 200, description: 'Locators updated successfully', schema: { example: { success: true, data: {}, message: 'Locators updated successfully' } } })
    async updateLocatorsByContext(@Query('context') context: string, @Body() locators: locatorDetails): Promise<any> {
        try {
            await this.locatorService.updateLocatorsByContext(context, locators);
            return {
                success: true,
                message: 'Locators updated successfully'
            };
        } catch (error) {
            return {
                success: false,
                message: `Error updating locators: ${error.message}`
            };
        }
    }

    @Delete()
    @ApiOperation({ summary: 'Delete locators by context and name', description: 'Deletes locators for a specific context' })
    @ApiResponse({ status: 200, description: 'Locators deleted successfully', schema: { example: { success: true, message: 'Locators deleted successfully' } } })
    async deleteLocatorsByContext(@Query('context') context: string, @Query('locatorName') locatorName: string): Promise<any> {
        const result = await this.locatorService.deleteLocatorsByContext(context, locatorName);
        return {
            success: result? true : false,
            message: result ? 'Locators deleted successfully' : 'Failed to delete locators'
        };
    }

}
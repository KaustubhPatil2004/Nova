import { BadRequestException, Body, Controller, Delete, Get, Post, Put, Query, Req } from "@nestjs/common";
import { ApiTags, ApiOperation, ApiResponse, ApiQuery } from "@nestjs/swagger";
import { LocatorService } from "../services/locator.service";
import { type locatorDetails, LocatorDocument } from "../schema/locators.schema";
import { JwtPayload } from "src/auth/jwt-payload.interface";

@ApiTags('locators')
@Controller("locator")
export class LocatorController {
    constructor(private readonly locatorService: LocatorService) { }

    @Get()
    @ApiOperation({ summary: 'Get locators by context', description: 'Retrieves all locators for a specific context' })
    @ApiQuery({ name: 'context', description: 'Context name to filter locators', example: 'login-page' })
    @ApiResponse({ status: 200, description: 'Locators retrieved successfully', schema: { example: { success: true, data: {}, message: 'Locators found successfully' } } })
    async getLocatorsByContext(@Query('context') context: string, @Req() req:any): Promise<any> {
        const jwtPayload = req.user as JwtPayload;
        const locators: LocatorDocument | null = await this.locatorService.findLocatorsByContext(context, jwtPayload);
        return {
            success: true,
            data: locators,
            message: locators ? 'Locators found successfully' : 'No locators found for the given context'
        };
    }

    @Put()
    @ApiOperation({ summary: 'Update locators by context', description: 'Updates locators for a specific context' })
    @ApiResponse({ status: 200, description: 'Locators updated successfully', schema: { example: { success: true, data: {}, message: 'Locators updated successfully' } } })
    async updateLocatorsByContext(@Query('context') context: string, @Body() locators: locatorDetails, @Req() req:any): Promise<any> {
        try {
            const jwtPayload = req.user as JwtPayload;
            await this.locatorService.updateLocatorsByContext(context, locators, jwtPayload);
            return {
                success: true,
                message: 'Locators updated successfully'
            };
        } catch (error : any) {
            return {
                success: false,
                message: `Error updating locators`
            };
        }
    }

    @Delete()
    @ApiOperation({ summary: 'Delete locators by context and name', description: 'Deletes locators for a specific context' })
    @ApiResponse({ status: 200, description: 'Locators deleted successfully', schema: { example: { success: true, message: 'Locators deleted successfully' } } })
    async deleteLocatorsByContext(@Query('context') context: string, @Query('locatorName') locatorName: string, @Req() req:any): Promise<any> {
        const jwtPayload = req.user as JwtPayload;
        const result = await this.locatorService.deleteLocatorsByContext(context, locatorName, jwtPayload);
        return {
            success: result && result.modifiedCount > 0,
            message: result && result.modifiedCount > 0 ? 'Locators deleted successfully' : 'Failed to delete locators'
        };
    }

    @Post()
    @ApiOperation({ summary: 'Add new locator to the context', description: 'Add new locator to the context' })
    @ApiResponse({ status: 200, description: 'Locators added successfully', schema: { example: { success: true, data: {}, message: 'Locators added successfully' } } })
    @ApiQuery({ name: 'replaceIfExists', required: false, description: 'When "true", overwrite an existing locator with the same name instead of rejecting the request' })
    async addNewLocator(@Query('context') context: string, @Query('replaceIfExists') replaceIfExists: string | undefined, @Body() locatorDetails: locatorDetails, @Req() req:any): Promise<any> {
        try {
            const jwtPayload = req.user as JwtPayload;
            if (replaceIfExists === 'true') {
                // addNewLocator itself upserts by locatorName (replaces in place if found), so this is
                // safe to call directly for the replace path without a separate update call.
                const data = await this.locatorService.addNewLocator(context, locatorDetails, jwtPayload);
                return {
                    success: true,
                    message: 'Locators added successfully',
                    data: data
                };
            }
            // Atomic add-only-if-absent: the previous check-then-write was two separate,
            // non-atomic calls, so two concurrent requests could both pass the check.
            const data = await this.locatorService.addLocatorIfAbsent(context, locatorDetails, jwtPayload);
            if (data === 'conflict') {
                throw new BadRequestException(`Locator with name ${locatorDetails.locatorName} already exists in context ${context}`);
            }
            return {
                success: true,
                message: 'Locators added successfully',
                data: data
            };
        } catch (error : any) {
            if (error instanceof BadRequestException) throw error;
            return {
                success: false,
                message: `Error adding locators`
            };
        }
    }


}
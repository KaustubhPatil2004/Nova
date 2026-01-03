import { Body, Controller, Get, Post, Put, Req, UnauthorizedException } from "@nestjs/common";
import { GlobalPropertiesService } from "../service/global-properties.service";
import { SaveGlobalPropertyDto } from "../dtos/save-gloabl-property.dto";
import type { Request } from "express";
import { JwtPayload } from "src/auth/jwt-payload.interface";


@Controller('resources/global-properties')
export class GlobalPropertiesController {
    constructor(
        private readonly globalPropertiesService: GlobalPropertiesService
    ) {}
    
    @Post("save")
    async saveGlobalProperty(@Body() body: SaveGlobalPropertyDto, @Req() request: Request) {
        const jwtPayload: JwtPayload = request.user as JwtPayload;
        if (!jwtPayload)
            throw new UnauthorizedException();
        const response = await this.globalPropertiesService.saveGlobalProperty(body, jwtPayload);
        return {
            id: response._id?.toString(),
            globalProperty: response.propertyName,
            appEnvironment: response.appEnvironment,
            isProtected: response.isProtected,
            value: response.isProtected ? undefined : response.propertyValue,
        };
    }

    @Get()
    async getGlobalProperties(@Req() request: Request) {
        const jwtPayload: JwtPayload = request.user as JwtPayload;
        if (!jwtPayload)
            throw new UnauthorizedException();
        const response = await this.globalPropertiesService.getGlobalProperties(jwtPayload);
        return {
            success: true,
            data: response
        };
    }

    @Put("edit")
    async editGlobalProperty(@Body() body: SaveGlobalPropertyDto, @Req() request: Request) {
        const jwtPayload: JwtPayload = request.user as JwtPayload;
        if (!jwtPayload)
            throw new UnauthorizedException();
        const response = await this.globalPropertiesService.editGlobalProperty(body, jwtPayload);
        return {
            id: response._id?.toString(),
            globalProperty: response.propertyName,
            appEnvironment: response.appEnvironment,
            isProtected: response.isProtected,
            value: response.isProtected ? undefined : response.propertyValue,
        };
    }


}   
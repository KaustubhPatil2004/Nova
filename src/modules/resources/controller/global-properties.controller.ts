import { Body, Controller, Get, Post, Req, UnauthorizedException } from "@nestjs/common";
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
        if(!jwtPayload)
            throw new UnauthorizedException();
        const response = await this.globalPropertiesService.saveGlobalProperty(body, jwtPayload);
        return {
            success: true,
            data: {
                propertyName: response.propertyName,
                appEnvironment: response.appEnvironment,
                isProtected: response.isProtected,
                propertyValue: response.propertyValue
            }
        };
    }

    @Get()
    async getGlobalProperties(@Req() request: Request) {
        const jwtPayload: JwtPayload = request.user as JwtPayload;
        if(!jwtPayload)
            throw new UnauthorizedException();
        const response = await this.globalPropertiesService.getGlobalProperties(jwtPayload);
        return {
            success: true,
            data: response
        };
    }

}   
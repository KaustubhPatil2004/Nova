import { Body, ConflictException, Controller, Delete, Get, HttpCode, NotFoundException, Param, Post, Put, Query, Req } from "@nestjs/common";
import { ApiService } from "../services/api.service";
import { SaveApiDto } from "../dtos/SaveApi.dto";
import { JwtPayload } from "src/auth/jwt-payload.interface";

@Controller('test-api')
export class ApiController{
    constructor(
        private readonly apiService: ApiService
    ){}

    @Post()
    @HttpCode(201)
    async addApi(@Body() requestBody: SaveApiDto, @Req() req:any){
        const jwtPayload = req.user as JwtPayload;
        try{
            const response =  await this.apiService.addApi(requestBody, jwtPayload);
            return response;
        } catch (error : any) {
            if(error.statusCode  === 409){
                throw new ConflictException(error.message);
            }   
            throw error;
        }
    }

    @Get()
    async getApisByContext(@Query('context') context: string, @Req() req:any){
        const jwtPayload = req.user as JwtPayload;
        try{
            const response = await this.apiService.getApisByContext(context, jwtPayload);
            return response;
        }
        catch (error : any) {
            if(error.statusCode  === 404){
                throw new NotFoundException(error.message);
            }
            throw error;
        }
    }

    @Put()
    @HttpCode(200)
    async updateApi(@Body() requestBody: SaveApiDto, @Req() req:any){
        const jwtPayload = req.user as JwtPayload;
        const response = await this.apiService.updateApi(requestBody, jwtPayload);
        return response;
    }

    @Delete()
    @HttpCode(200)
    async deleteApi(@Body() requestBody: SaveApiDto, @Req() req:any){
        const jwtPayload = req.user as JwtPayload;
        const response = await this.apiService.deleteApi(requestBody, jwtPayload);
        return response;
    }

}
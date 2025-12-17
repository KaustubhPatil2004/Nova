import { Body, ConflictException, Controller, Get, HttpCode, NotFoundException, Param, Post, Query } from "@nestjs/common";
import { ApiService } from "../services/api.service";
import { RequestBody } from "../schema/api.schema";
import { SaveApiDto } from "../dtos/SaveApi.dto";

@Controller('test-api')
export class ApiController{
    constructor(
        private readonly apiService: ApiService
    ){}

    @Post()
    @HttpCode(201)
    async addApi(@Body() requestBody: SaveApiDto){
        try{
            const response =  await this.apiService.addApi(requestBody);
            return response;
        } catch (error) {
            if(error.statusCode  === 409){
                throw new ConflictException(error.message);
            }   
            throw error;
        }
    }

    @Get()
    async getApisByContext(@Query('context') context: string){
        try{
            const response = await this.apiService.getApisByContext(context);
            return response;
        }
        catch (error) {
            if(error.statusCode  === 404){
                throw new NotFoundException(error.message);
            }
            throw error;
        }
    }

}
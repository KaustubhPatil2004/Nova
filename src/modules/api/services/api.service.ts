import { Injectable, NotFoundException } from "@nestjs/common";
import { ApiDocument, ApiModel } from "../schema/api.schema";
import { InjectModel } from "@nestjs/mongoose";
import { Model } from "mongoose";
import { SaveApiDto } from "../dtos/SaveApi.dto";
import { JwtPayload } from "src/auth/jwt-payload.interface";

@Injectable()
export class ApiService {
    constructor(
        @InjectModel(ApiModel.name) private readonly requestBodyModel: Model<ApiDocument>
    ){}

    async addApi(requestBody: SaveApiDto, jwtPayload:JwtPayload): Promise<ApiModel> {
        const existingApi = await this.requestBodyModel.findOne({ apiName: requestBody.apiName}).exec();
        if(existingApi && ((existingApi.squad && existingApi.squad === jwtPayload.squad) || (existingApi.team && existingApi.team === jwtPayload.team))){
            throw {
                success: false,
                message: `API with name "${requestBody.apiName}" already exists`,
                error: 'Conflict',
                statusCode: 409
            };
        }

        const newApi = new this.requestBodyModel(requestBody);
        newApi.createdBy = jwtPayload.email;
        newApi.createdAt = new Date();
        newApi.modifiedBy = jwtPayload.email;
        newApi.modifiedAt = new Date();
        newApi.squad = jwtPayload.squad;
        newApi.team = jwtPayload.team;
        return await newApi.save();
    }

    async getApisByContext(context: string,jwtPayload:JwtPayload): Promise<ApiModel[]> {
        const apis = await this.requestBodyModel.find({ context : context }).exec();
        apis.filter(api => {
            if(api.squad && api.squad !== jwtPayload.squad){
                return false;
            }
            if(api.team && api.team !== jwtPayload.team){
                return false;
            }
            return true;
        });
        if(apis.length === 0){
            throw new NotFoundException(`No APIs found in context "${context}"`);
        }
        return apis;
    }

    async getApiByApiNameAndContext(apiName: string, context: string): Promise<ApiModel> {
        const apis = await this.requestBodyModel.find({ apiName: apiName, context: context }).exec();
        return apis[0];
    }

    async updateApi(requestBody: SaveApiDto,jwtPayload:JwtPayload) {
        const existingApi = await this.requestBodyModel.findOne({_id: requestBody._id, context: requestBody.context }).exec();
        if(!existingApi){
            throw new NotFoundException(`API with name "${requestBody.apiName}" not found in context "${requestBody.context}"`);
        }
        if((existingApi.squad && existingApi.squad !== jwtPayload.squad) || (existingApi.team && existingApi.team !== jwtPayload.team)){
            throw new NotFoundException(`API with name "${requestBody.apiName}" not found in context "${requestBody.context}"`);
        }
        existingApi.apiName = requestBody.apiName;
        existingApi.method = requestBody.method;
        existingApi.url = requestBody.url;
        existingApi.requestType = requestBody.requestType;
        existingApi.headers = requestBody.headers;
        existingApi.body = requestBody.body;
        existingApi.modifiedBy = jwtPayload.email;
        existingApi.modifiedAt = new Date();

        return await existingApi.save();
    }

    async deleteApi(requestBody: SaveApiDto, jwtPayload: JwtPayload) {
        const existingApi = await this.requestBodyModel.findOne({_id: requestBody._id, context: requestBody.context }).exec();
        if(!existingApi){
            throw new NotFoundException(`API with name "${requestBody.apiName}" not found in context "${requestBody.context}"`);
        }
        if((existingApi.squad && existingApi.squad !== jwtPayload.squad) || (existingApi.team && existingApi.team !== jwtPayload.team)){
            throw new NotFoundException(`API with name "${requestBody.apiName}" not found in context "${requestBody.context}"`);
        }
        await this.requestBodyModel.deleteOne({_id: requestBody._id, context: requestBody.context }).exec();
        return {
            success: true,
            message: `API with name "${requestBody.apiName}" deleted successfully from context "${requestBody.context}"`
        };
    }
}
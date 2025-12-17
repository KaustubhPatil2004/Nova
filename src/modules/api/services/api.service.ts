import { Injectable } from "@nestjs/common";
import { ApiDocument, ApiModel, RequestBody } from "../schema/api.schema";
import { InjectModel } from "@nestjs/mongoose";
import { Model } from "mongoose";
import { SaveApiDto } from "../dtos/SaveApi.dto";

@Injectable()
export class ApiService {
    constructor(
        @InjectModel(ApiModel.name) private readonly requestBodyModel: Model<ApiDocument>
    ){}

    async addApi(requestBody: SaveApiDto): Promise<ApiModel> {
        const existingApi = await this.requestBodyModel.findOne({ apiName: requestBody.apiName}).exec();
        if(existingApi){
            throw {
                success: false,
                message: `API with name "${requestBody.apiName}" already exists`,
                error: 'Conflict',
                statusCode: 409
            };
        }

        const newApi = new this.requestBodyModel(requestBody);
        newApi.createdBy = "system";
        newApi.createdAt = new Date();
        newApi.modifiedBy = "system";
        newApi.modifiedAt = new Date();
        return await newApi.save();
    }

    async getApisByContext(context: string): Promise<ApiModel[]> {
        const apis = await this.requestBodyModel.find({ context : context }).exec();
        return apis;
    }

    async getApiByApiNameAndContext(apiName: string, context: string): Promise<ApiModel> {
        const apis = await this.requestBodyModel.find({ apiName: apiName, context: context }).exec();
        return apis[0];
    }
}
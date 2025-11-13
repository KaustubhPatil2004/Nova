import { Injectable } from "@nestjs/common";
import { ContextSchema, ContextDocument } from "../schema/context.schema";
import { InjectModel } from "@nestjs/mongoose/dist/common/mongoose.decorators";
import { Model } from "mongoose";
import { CreateContextDto } from "../dtos/create-context.dto";

@Injectable()
export class ContextService {
    constructor(@InjectModel(ContextSchema.name) private contextModel: Model<ContextDocument>) { }

    async createContext(data: CreateContextDto): Promise<ContextDocument> {
        const existingContext = await this.contextModel.findOne({name: data.name}).exec();
        if (existingContext) {
            throw {
                success: false,
                message: `Context with name "${data.name}" already exists`,
                error: 'Conflict',
                statusCode: 409
            };
        }
        const context = new this.contextModel(data);
        return context.save();
    }

    async getAllContexts(): Promise<ContextDocument[]> {
        return this.contextModel
            .find({ isActive: true })
            .select('name description createdAt updatedAt')
            .sort({ createdAt: -1 })
            .exec();
    }

    async getContextByName(name: string): Promise<ContextDocument | null> {
        return this.contextModel.findOne({ name: name }).exec();
    }

}
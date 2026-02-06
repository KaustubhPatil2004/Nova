import { Injectable } from "@nestjs/common";
import { ContextSchema, ContextDocument } from "../schema/context.schema";
import { InjectModel } from "@nestjs/mongoose/dist/common/mongoose.decorators";
import { Model } from "mongoose";
import { CreateContextDto } from "../dtos/create-context.dto";
import { JwtPayload } from "src/auth/jwt-payload.interface";

@Injectable()
export class ContextService {
    constructor(@InjectModel(ContextSchema.name) private contextModel: Model<ContextDocument>) { }

    async createContext(data: CreateContextDto, jwtPayload: JwtPayload): Promise<ContextDocument> {
        const existingContext = await this.contextModel.findOne({
            name: data.name,
            $or: [
                { team: jwtPayload.team },
                { team: { $exists: false } }
            ]
        }).exec();
        if (existingContext) {
            throw {
                success: false,
                message: `Context with name "${data.name}" already exists`,
                error: 'Conflict',
                statusCode: 409
            };
        }
        const context = new this.contextModel(data);
        context.createdBy = jwtPayload.email;
        context.team = jwtPayload.team;
        context.squad = jwtPayload.squad;
        return context.save();
    }

    async getAllContexts(jwtPayload: JwtPayload): Promise<ContextDocument[]> {
        return await this.contextModel
            .find({ isActive: true, $or: [{ team: jwtPayload.team }, { team: { $exists: false } }] })
            .select('name description createdAt updatedAt')
            .sort({ createdAt: -1 })
            .exec();
    }

    async getContextByName(name: string, jwtPayload?: JwtPayload): Promise<ContextDocument | null> {
        if (jwtPayload) {
            return this.contextModel.findOne({
                name: name,
                $or: [
                    { team: jwtPayload.team },
                    { team: { $exists: false } }
                ]
            }).exec();
        }
        return this.contextModel.findOne({ name: name }).exec();
    }

}
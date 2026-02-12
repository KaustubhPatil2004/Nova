import { Injectable } from "@nestjs/common";
import { ContextSchema, ContextDocument } from "../schema/context.schema";
import { InjectModel } from "@nestjs/mongoose/dist/common/mongoose.decorators";
import { Model } from "mongoose";
import { CreateContextDto } from "../dtos/create-context.dto";
import { JwtPayload } from "src/auth/jwt-payload.interface";
import { AccessControlService } from "src/common/test-executor/service/access-control.service";

@Injectable()
export class ContextService {
    constructor(
        @InjectModel(ContextSchema.name) private contextModel: Model<ContextDocument>,
        private readonly accessControlService: AccessControlService
    ) { }

    async createContext(data: CreateContextDto, jwtPayload: JwtPayload): Promise<ContextDocument> {
        const teamFilter = this.accessControlService.getTeamFilter(jwtPayload);
        const existingContext = await this.contextModel.findOne({
            name: data.name,
            ...teamFilter
        }).exec();
        if (existingContext) {
            throw {
                success: false,
                message: `Context with name "${data.name}" already exists`,
                error: 'Conflict',
                statusCode: 409
            };
        }
        const { team, squad } = this.accessControlService.getActiveTeamSquad(jwtPayload);
        const context = new this.contextModel(data);
        context.createdBy = jwtPayload.email;
        context.team = team;
        context.squad = squad;
        return context.save();
    }

    async getAllContexts(jwtPayload: JwtPayload): Promise<ContextDocument[]> {
        const teamFilter = this.accessControlService.getTeamFilter(jwtPayload);
        return await this.contextModel
            .find({ isActive: true, ...teamFilter })
            .select('name description createdAt updatedAt')
            .sort({ createdAt: -1 })
            .exec();
    }

    async getContextByName(name: string, jwtPayload?: JwtPayload): Promise<ContextDocument | null> {
        if (jwtPayload) {
            const teamFilter = this.accessControlService.getTeamFilter(jwtPayload);
            return this.contextModel.findOne({
                name: name,
                ...teamFilter
            }).exec();
        }
        return this.contextModel.findOne({ name: name }).exec();
    }

}
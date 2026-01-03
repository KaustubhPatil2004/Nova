import { BadRequestException, Injectable } from "@nestjs/common";
import { InjectModel } from "@nestjs/mongoose";
import { GlobalPropertiesDocument, GlobalPropertiesModel } from "../schema/global-properties.schema";
import { Model } from "mongoose";
import { SaveGlobalPropertyDto } from "../dtos/save-gloabl-property.dto";
import { JwtPayload } from "src/auth/jwt-payload.interface";
import { EncryptionService } from "src/common/test-executor/service/encryption.service";

@Injectable()
export class GlobalPropertiesService {

    constructor(
        @InjectModel(GlobalPropertiesModel.name) private globalPropertiesModel: Model<GlobalPropertiesDocument>,
        private encryptionService: EncryptionService,
    ) { }

    async saveGlobalProperty(body: SaveGlobalPropertyDto, jwtPayload: JwtPayload): Promise<GlobalPropertiesModel> {
        let propertyValue = body.propertyValue;

        if (body.isProtected) {
            try {
                propertyValue = this.encryptionService.encrypt(body.propertyValue);
            } catch (error) {
                throw new BadRequestException('Failed to encrypt property value');
            }
        }
        const newGlobalProperty = new this.globalPropertiesModel({
            propertyName: body.propertyName,
            propertyValue: propertyValue,
            appEnvironment: body.appEnvironment,
            isProtected: body.isProtected,
            squadName: jwtPayload.squad,
            teamName: jwtPayload.team,
            createdBy: jwtPayload.email,
            updatedBy: jwtPayload.email
        });
        return newGlobalProperty.save();
    }

    async getGlobalProperties(jwtPayload: JwtPayload): Promise<SaveGlobalPropertyDto[]> {
        const data = await this.globalPropertiesModel
            .find({ squadName: jwtPayload.squad, teamName: jwtPayload.team })
            .select('propertyName propertyValue appEnvironment isProtected')
            .exec();
        return data.map(property => ({
            propertyName: property.propertyName,
            propertyValue: property.propertyValue,
            appEnvironment: property.appEnvironment,
            isProtected: property.isProtected,
        }));
    }
}
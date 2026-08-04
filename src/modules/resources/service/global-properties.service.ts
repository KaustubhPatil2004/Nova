import { BadRequestException, Injectable } from "@nestjs/common";
import { InjectModel } from "@nestjs/mongoose";
import { GlobalPropertiesDocument, GlobalPropertiesModel } from "../schema/global-properties.schema";
import { Model } from "mongoose";
import { GlobalPropertiesResponseDto, SaveGlobalPropertyDto } from "../dtos/save-gloabl-property.dto";
import { JwtPayload } from "src/auth/jwt-payload.interface";
import { EncryptionService } from "src/common/test-executor/service/encryption.service";
import { AccessControlService } from "src/common/test-executor/service/access-control.service";

@Injectable()
export class GlobalPropertiesService {

    constructor(
        @InjectModel(GlobalPropertiesModel.name) private globalPropertiesModel: Model<GlobalPropertiesDocument>,
        private encryptionService: EncryptionService,
        private readonly accessControlService: AccessControlService,
    ) { }

    /**
     * Get MongoDB filter for team-based access for global properties.
     * Uses the 'teamName' field (squadName is informational only, not part of access scoping).
     */
    private getGlobalPropertiesTeamFilter(jwtPayload: JwtPayload): object {
        if (this.accessControlService.isAdmin(jwtPayload)) {
            return {}; // Admin has access to all
        }
        
        const userTeams = jwtPayload.teams.map(t => t.team);
        
        return {
            $or: [
                { teamName: { $in: userTeams } },
                { teamName: { $exists: false } },
                { teamName: null },
                { teamName: '' }
            ]
        };
    }

    isGlobalPropertyValid(globalProperty:SaveGlobalPropertyDto): boolean {
        if(!globalProperty.propertyName || globalProperty.propertyName.trim() === ''
            || !globalProperty.appEnvironment || globalProperty.appEnvironment.trim() === ''
            || !globalProperty.propertyValue || globalProperty.propertyValue.trim() === '') {
            throw new BadRequestException('Global property name, environment and value are required fields');
        }
        return true;
    }

    async saveGlobalProperty(body: SaveGlobalPropertyDto, jwtPayload: JwtPayload): Promise<GlobalPropertiesDocument> {
        const { team, squad } = this.accessControlService.getActiveTeamSquad(jwtPayload);
        const existingData = await this.globalPropertiesModel
            .find({ teamName: team, propertyName: body.propertyName})
            .select('propertyName propertyValue appEnvironment isProtected')
            .exec();
        if (existingData && existingData.length > 0) {
            throw new BadRequestException('Global property with the same name already exists');
        }
        this.isGlobalPropertyValid(body);
        let propertyValue = body.propertyValue;

        if (body.isProtected) {
            try {
                propertyValue = this.encryptionService.encrypt(body.propertyValue);
            } catch (error : any) {
                throw new BadRequestException('Failed to encrypt property value');
            }
        }
        const newGlobalProperty = new this.globalPropertiesModel({
            propertyName: body.propertyName,
            propertyValue: propertyValue,
            appEnvironment: body.appEnvironment,
            isProtected: body.isProtected,
            squadName: squad,
            teamName: team,
            createdBy: jwtPayload.email,
            updatedBy: jwtPayload.email
        });
        return newGlobalProperty.save();
    }

    async getGlobalProperties(jwtPayload: JwtPayload, isProtectedDataRequired: boolean = false): Promise<any[]> {
        const teamFilter = this.getGlobalPropertiesTeamFilter(jwtPayload);
        const data = await this.globalPropertiesModel
            .find(teamFilter)
            .select('propertyName propertyValue appEnvironment isProtected')
            .exec();
        return data.map(property => ({
            id: property._id.toString(),
            globalProperty: property.propertyName,
            value: ((isProtectedDataRequired && property.isProtected) || !property.isProtected) ? property.propertyValue : undefined,
            appEnvironment: property.appEnvironment,
            isProtected: property.isProtected,
        }));
    }

    async getDecryptedGlobalProperties(team: string): Promise<GlobalPropertiesResponseDto[]> {
        const data = await this.globalPropertiesModel
            .find({ teamName: team})
            .select('_id propertyName propertyValue appEnvironment isProtected')
            .exec();
        return data.map(property => {
            let decryptedValue = property.propertyValue;
            try {
                if(property.isProtected)
                    decryptedValue = this.encryptionService.decrypt(property.propertyValue);
            } catch (error : any) {
                decryptedValue = 'Decryption failed';
            }   
            return {
                id: property._id.toString(),
                globalProperty: property.propertyName,
                value: decryptedValue,
                appEnvironment: property.appEnvironment,
                isProtected: property.isProtected,
            };
        });
    }

    async editGlobalProperty(body: SaveGlobalPropertyDto, jwtPayload: JwtPayload): Promise<GlobalPropertiesDocument> {
        const teamFilter = this.getGlobalPropertiesTeamFilter(jwtPayload);
        let existingData = await this.globalPropertiesModel.findOne({
                _id: body.id,
                ...teamFilter
            }).exec();
        if (!existingData) {
            throw new BadRequestException('Global property not found');
        }
        this.isGlobalPropertyValid(body);
        let propertyValue = body.propertyValue;

        if (body.isProtected) {
            try {
                propertyValue = this.encryptionService.encrypt(body.propertyValue);
            } catch (error : any) {
                throw new BadRequestException('Failed to encrypt property value');
            }
        }
        existingData.propertyName = body.propertyName;
        existingData.appEnvironment = body.appEnvironment;
        existingData.isProtected = body.isProtected;
        existingData.propertyValue = propertyValue;
        existingData.updatedBy = jwtPayload.email;
        existingData.updatedAt = new Date();
        return existingData.save();
    }
}
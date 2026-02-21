import { Injectable } from "@nestjs/common";
import { InjectModel } from "@nestjs/mongoose";
import { Model } from "mongoose";
import { LocatorsSchema, LocatorDocument, locatorDetails, LocatorFingerPrint } from "../schema/locators.schema";
import { JwtPayload } from "src/auth/jwt-payload.interface";
import { AccessControlService } from "src/common/test-executor/service/access-control.service";

@Injectable()
export class LocatorService {
    constructor(
        @InjectModel(LocatorsSchema.name) private locatorModel: Model<LocatorDocument>,
        private readonly accessControlService: AccessControlService
    ) { }

    async addNewLocator(context: string, locatorDetails: locatorDetails, jwtPayload: JwtPayload): Promise<LocatorDocument | null> {
        const teamFilter = this.accessControlService.getTeamFilter(jwtPayload);
        let existingLocator = await this.locatorModel.findOne({
            context,
            ...teamFilter
        }).exec();
        
        const { team, squad } = this.accessControlService.getActiveTeamSquad(jwtPayload);
        
        if (!existingLocator) {
            existingLocator = new this.locatorModel({ 
                context: context, 
                locators: [locatorDetails], 
                team: team, 
                squad: squad 
            });
        } else {
            if (!existingLocator.team) {
                existingLocator.team = team;
                existingLocator.squad = squad;
            }
            const existingLocatorIndex = existingLocator.locators.findIndex(loc => loc.locatorName === locatorDetails.locatorName);
            if (existingLocatorIndex !== -1) {
                existingLocator.locators[existingLocatorIndex] = locatorDetails;
                return existingLocator.save();
            }
            existingLocator.locators.push(locatorDetails);
        }
        return existingLocator.save();
    }

    async findAllLocators(jwtPayload: JwtPayload): Promise<LocatorDocument[]> {
        const teamFilter = this.accessControlService.getTeamFilter(jwtPayload);
        return this.locatorModel.find(teamFilter).exec();
    }

    async findLocatorsByContext(context: string, jwtPayload: JwtPayload): Promise<LocatorDocument | null> {
        const teamFilter = this.accessControlService.getTeamFilter(jwtPayload);
        return this.locatorModel.findOne({ context, ...teamFilter }).exec();
    }

    async findLocatorsByContextAndName(context: string, locatorName: string, jwtPayload: JwtPayload): Promise<locatorDetails | null> {
        const teamFilter = this.accessControlService.getTeamFilter(jwtPayload);
        const doc = await this.locatorModel.findOne({ context, ...teamFilter }).lean().exec();
        if (!doc || !doc.locators) return null;
        return doc.locators.find(loc => loc.locatorName === locatorName) || null;
    }

    async updateLocatorsByContext(context: string, locators: locatorDetails, jwtPayload: JwtPayload): Promise<LocatorDocument | null> {
        console.log('Updating locators for context:', context, 'with locators:', locators);

        const teamFilter = this.accessControlService.getTeamFilter(jwtPayload);
        const result = await this.locatorModel.updateOne(
            {
                context: context,
                ...teamFilter,
                'locators.locatorName': locators.locatorName
            },
            {
                $set: {
                    'locators.$': locators
                }
            }
        ).exec();

        console.log('Update result:', {
            matchedCount: result.matchedCount,
            modifiedCount: result.modifiedCount
        });

        // If no document was matched, the locator doesn't exist
        if (result.matchedCount === 0) {
            console.log('No matching document found, adding new locator');
            return this.addNewLocator(context, locators, jwtPayload);
        }

        // Return the updated document
        return this.locatorModel.findOne({ context, ...teamFilter }).exec();
    }

    async deleteLocatorsByContext(context: string, locatorName: string, jwtPayload: JwtPayload) {
        const teamFilter = this.accessControlService.getTeamFilter(jwtPayload);
        const result = await this.locatorModel.updateOne(
            { context: context, ...teamFilter },
            { $pull: { locators: { locatorName: locatorName } } }
        ).exec();
        return result;
    }

    async findLocatorByContextAndFingerprint(context: string, jwtPayload: JwtPayload, fingerprint?: LocatorFingerPrint): Promise<locatorDetails | null> {
        console.log("Finding locator for context:", context, "with fingerprint:", fingerprint);
        if (!fingerprint) return null;

        const activeKeys = Object.entries(fingerprint).filter(([_, value]) => value !== undefined).map(([key]) => key);
        if (activeKeys.length === 0) {
            return null;
        }

        const teamFilter = this.accessControlService.getTeamFilter(jwtPayload);
        const doc = await this.locatorModel.findOne({ context, ...teamFilter }).lean().exec();
        if (!doc || !doc.locators) return null;

        for (const locator of doc.locators) {
            let match = true;
            for (const key of activeKeys) {
                const value = (fingerprint as any)[key];
                if (!locator.fingerprint || locator.fingerprint[key] !== value) {
                    match = false;
                    break;
                }
            }
            if (match) return locator;
        }
        return null;
    }
}

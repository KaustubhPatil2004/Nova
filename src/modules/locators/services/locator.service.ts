import { Injectable } from "@nestjs/common";
import { InjectModel } from "@nestjs/mongoose";
import { Model } from "mongoose";
import { LocatorsSchema, LocatorDocument, locatorDetails, LocatorFingerPrint } from "../schema/locators.schema";
import { JwtPayload } from "src/auth/jwt-payload.interface";
import { AccessControlService } from "src/common/test-executor/service/access-control.service";

@Injectable()
export class LocatorService {
    // ✅ Track callback listeners registered by active client gateways
    private onLocatorsChangedCallback?: (context: string, jwtPayload: JwtPayload) => void;

    constructor(
        @InjectModel(LocatorsSchema.name) private locatorModel: Model<LocatorDocument>,
        private readonly accessControlService: AccessControlService
    ) { }

    // ✅ Register method for the gateway to hook into database changes
    public registerLocatorsChangedListener(callback: (context: string, jwtPayload: JwtPayload) => void) {
        this.onLocatorsChangedCallback = callback;
    }

    private async triggerLocatorsRefresh(context: string, jwtPayload: JwtPayload) {
        if (this.onLocatorsChangedCallback) {
            this.onLocatorsChangedCallback(context, jwtPayload);
        }
    }

    async addNewLocator(context: string, locatorDetails: locatorDetails, jwtPayload: JwtPayload): Promise<LocatorDocument | null> {
        const teamFilter = this.accessControlService.getTeamFilter(jwtPayload);
        let existingLocator = await this.locatorModel.findOne({ context, ...teamFilter }).exec();
        const { team, squad } = this.accessControlService.getActiveTeamSquad(jwtPayload);
        
        let savedDoc: LocatorDocument;
        if (!existingLocator) {
            existingLocator = new this.locatorModel({ context, locators: [locatorDetails], team, squad });
            savedDoc = await existingLocator.save();
        } else {
            if (!existingLocator.team) {
                existingLocator.team = team;
                existingLocator.squad = squad;
            }
            const index = existingLocator.locators.findIndex(loc => loc.locatorName === locatorDetails.locatorName);
            if (index !== -1) {
                existingLocator.locators[index] = locatorDetails;
                savedDoc = await existingLocator.save();
            } else {
                existingLocator.locators.push(locatorDetails);
                savedDoc = await existingLocator.save();
            }
        }
        // ✅ Broadcast update on addition
        await this.triggerLocatorsRefresh(context, jwtPayload);
        return savedDoc;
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
        await this.triggerLocatorsRefresh(context, jwtPayload);
        return this.locatorModel.findOne({ context, ...teamFilter }).exec();
    }

    async deleteLocatorsByContext(context: string, locatorName: string, jwtPayload: JwtPayload) {
        const teamFilter = this.accessControlService.getTeamFilter(jwtPayload);
        const result = await this.locatorModel.updateOne(
            { context: context, ...teamFilter },
            { $pull: { locators: { locatorName: locatorName } } }
        ).exec();
        await this.triggerLocatorsRefresh(context, jwtPayload);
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
            if (!locator.fingerprint) continue;

            const storedKeys = Object.entries(locator.fingerprint).filter(([_, value]) => value !== undefined).map(([key]) => key);

            // Require the two fingerprints to have the exact same set of populated fields — otherwise a
            // sparse fingerprint (common for generic elements) can spuriously match an unrelated saved
            // locator that merely shares those few fields, silently discarding a freshly computed good
            // locator in favor of a stale, unrelated one.
            if (storedKeys.length !== activeKeys.length) continue;
            if (!activeKeys.every(key => storedKeys.includes(key))) continue;

            const isMatch = activeKeys.every(key => (locator.fingerprint as any)[key] === (fingerprint as any)[key]);
            if (isMatch) return locator;
        }
        return null;
    }
}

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

    // Atomic add-only-if-absent: avoids the TOCTOU race between a separate
    // "does this name exist" check and a later, non-atomic save().
    async addLocatorIfAbsent(context: string, locatorDetails: locatorDetails, jwtPayload: JwtPayload): Promise<LocatorDocument | 'conflict'> {
        const teamFilter = this.accessControlService.getTeamFilter(jwtPayload);
        const { team, squad } = this.accessControlService.getActiveTeamSquad(jwtPayload);

        // Atomic: push only if no locator with this name exists yet in the document.
        const pushed = await this.locatorModel.findOneAndUpdate(
            { context, ...teamFilter, 'locators.locatorName': { $ne: locatorDetails.locatorName } },
            { $push: { locators: locatorDetails } },
            { new: true }
        ).exec();
        if (pushed) {
            await this.triggerLocatorsRefresh(context, jwtPayload);
            return pushed;
        }

        // No match above: either the name already exists, or the context document doesn't exist yet.
        const exists = await this.locatorModel.exists({ context, ...teamFilter });
        if (exists) {
            return 'conflict';
        }

        // Create-time identity is {context, team} — the creating user's own team, not the
        // broader read-time teamFilter (which is {} for admins and would let an upsert match
        // any existing document for this context regardless of which team owns it).
        try {
            const created = await this.locatorModel.findOneAndUpdate(
                { context, team },
                { $setOnInsert: { team, squad }, $push: { locators: locatorDetails } },
                { new: true, upsert: true }
            ).exec();
            await this.triggerLocatorsRefresh(context, jwtPayload);
            return created!;
        } catch (error: any) {
            // Duplicate-key error (E11000) means a concurrent request won the race and created
            // the {context, team} document first. Fall back to the atomic push-if-absent path
            // now that it exists, so this request still succeeds instead of throwing a 500.
            if (error?.code !== 11000) throw error;

            const pushedAfterRace = await this.locatorModel.findOneAndUpdate(
                { context, team, 'locators.locatorName': { $ne: locatorDetails.locatorName } },
                { $push: { locators: locatorDetails } },
                { new: true }
            ).exec();
            if (pushedAfterRace) {
                await this.triggerLocatorsRefresh(context, jwtPayload);
                return pushedAfterRace;
            }
            return 'conflict';
        }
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

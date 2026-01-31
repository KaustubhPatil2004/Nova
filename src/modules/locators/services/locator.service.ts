import { InjectModel } from "@nestjs/mongoose";
import { Model } from "mongoose";
import { LocatorsSchema, LocatorDocument, locatorDetails, LocatorFingerPrint } from "../schema/locators.schema";


export class LocatorService {
    constructor(@InjectModel(LocatorsSchema.name) private locatorModel: Model<LocatorDocument>) { }

    async addNewLocator(context: string, locatorDetails: locatorDetails): Promise<LocatorDocument | null> {
        let existingLocator = await this.locatorModel.findOne({ context }).exec();
        if (!existingLocator) {
            existingLocator = new this.locatorModel({ context: context, locators: [locatorDetails] });
        } else {
            const existingLocatorIndex = existingLocator.locators.findIndex(loc => loc.locatorName === locatorDetails.locatorName);
            if (existingLocatorIndex !== -1) {
                existingLocator.locators[existingLocatorIndex] = locatorDetails;
                return existingLocator.save();
            }
            existingLocator.locators.push(locatorDetails);
        }
        return existingLocator.save();
    }

    async findAllLocators(): Promise<LocatorDocument[]> {
        return this.locatorModel.find().exec();
    }

    async findLocatorsByContext(context: string): Promise<LocatorDocument | null> {
        return this.locatorModel.findOne({ context }).exec();
    }

    async findLocatorsByContextAndName(context: string, locatorName: string): Promise<locatorDetails | null> {
        const doc = await this.locatorModel.findOne({ context }).lean().exec();
        if (!doc || !doc.locators) return null;
        return doc.locators.find(loc => loc.locatorName === locatorName) || null;
    }

    async updateLocatorsByContext(context: string, locators: locatorDetails): Promise<LocatorDocument | null> {
        console.log('Updating locators for context:', context, 'with locators:', locators);

        const result = await this.locatorModel.updateOne(
            {
                context: context,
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
            return this.addNewLocator(context, locators);
        }

        // Return the updated document
        return this.locatorModel.findOne({ context }).exec();
    }

    async deleteLocatorsByContext(context: string, locatorName: string) {
        const result = await this.locatorModel.updateOne(
            { context: context },
            { $pull: { locators: { locatorName: locatorName } } }
        ).exec();
        return result;
    }

    async findLocatorByContextAndFingerprint(context: string, fingerprint?: LocatorFingerPrint): Promise<locatorDetails | null> {
        console.log("Finding locator for context:", context, "with fingerprint:", fingerprint);
        if (!fingerprint) return null;

        const activeKeys = Object.entries(fingerprint).filter(([_, value]) => value !== undefined).map(([key]) => key);
        if (activeKeys.length === 0) {
            return null;
        }

        const doc = await this.locatorModel.findOne({ context }).lean().exec();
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

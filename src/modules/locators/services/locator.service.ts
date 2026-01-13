import { InjectModel } from "@nestjs/mongoose";
import { Model } from "mongoose";
import { LocatorsSchema, LocatorDocument, locatorDetails } from "../schema/locators.schema";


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
}

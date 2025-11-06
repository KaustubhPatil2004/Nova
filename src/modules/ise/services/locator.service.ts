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
            if(existingLocatorIndex !== -1){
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
}

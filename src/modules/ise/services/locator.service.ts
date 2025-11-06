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
            existingLocator.locators.push(locatorDetails);
        }
        return existingLocator.save();
    }

    async findAllLocators(): Promise<LocatorDocument[]> {
        return this.locatorModel.find().exec();
    }

    // async findLocatorById(id: string): Promise<LocatorDocument> {
    //     return this.locatorModel.findById(id).exec();
    // }

    // async updateLocator(id: string, updateLocatorDto: UpdateLocatorDto): Promise<LocatorDocument> {
    //     return this.locatorModel.findByIdAndUpdate(id, updateLocatorDto, { new: true }).exec();
    // }

    // async deleteLocator(id: string): Promise<LocatorDocument> {
    //     return this.locatorModel.findByIdAndDelete(id).exec();
    // }
}

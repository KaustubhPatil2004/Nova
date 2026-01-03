import { Prop, Schema, SchemaFactory } from "@nestjs/mongoose";
import { Types, Document } from "mongoose";

@Schema({collection: "Resource"})
export class GlobalPropertiesModel{
     _id?: Types.ObjectId;

    @Prop({type: String})
    squadName: string;

    @Prop({type: String})
    teamName: string;

    @Prop({type: String})
    propertyName: string;

    @Prop({type: String})
    propertyValue: string;

    @Prop({type: String})
    appEnvironment: string;

    @Prop({default: false})
    isProtected: boolean;

    @Prop({type: Date, default: Date.now})
    createdAt: Date;

    @Prop({type: Date, default: Date.now})
    updatedAt: Date;

    @Prop({type: String})
    createdBy: string;

    @Prop({type: String})
    updatedBy: string;
}

export const GlobalPropertiesSchema = SchemaFactory.createForClass(GlobalPropertiesModel);
export type GlobalPropertiesDocument = GlobalPropertiesModel & Document;
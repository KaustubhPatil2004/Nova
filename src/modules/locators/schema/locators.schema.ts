import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';

export type LocatorDocument = LocatorsSchema & Document;
export interface locator {
    type: string,
    locator: string
}
export interface locatorDetails {
    locatorName: string,
    locators: locator[],
    isFromIframe: boolean,
    iframeSource: string,
    iframeId: string | null,
    iframeSrc: string | null,
    iframeName?: string | null,
}


@Schema()
export class LocatorsSchema {
    @Prop({ required: true })
    context: string;

    @Prop()
    locators: locatorDetails[];
}

export const LocatorSchema = SchemaFactory.createForClass(LocatorsSchema);
import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';

export type LocatorDocument = LocatorsSchema & Document;
export interface locator {
    type: string,
    locator: string
}
export interface LocatorFingerPrint {
    text?: string;
    title?: string;
    href?: string;
    className?: string;
    position?: number;
    parentText?: string;
    id?: string;
    name?: string;
    placeholder?: string;
    type?: string;
    value?: string;
    role?: string;
    ariaLabel?: string;
    tagName?: string;
    dataTestId?: string;
    dataCellValue?: string;
    dataLabel?: string;
    dataColKey?: string;
    isInTable?: boolean;
    columnIndex?: number;
    rowIndex?: number;

}
export interface locatorDetails {
    locatorName: string,
    locators: locator[],
    isFromIframe: boolean,
    iframeSource: string,
    iframeId: string | null,
    iframeSrc: string | null,
    iframeName?: string | null,
    fingerprint?: {
        text?: string;
        title?: string;
        href?: string;
        className?: string;
        position?: number;
        parentText?: string;
        id?: string;
        name?: string;
        placeholder?: string;
        type?: string;
        value?: string;
        role?: string;
        ariaLabel?: string;
        tagName?: string;
        dataTestId?: string;
        dataCellValue?: string;
        dataLabel?: string;
        dataColKey?: string;
        isInTable?: boolean;
        columnIndex?: number;
        rowIndex?: number;
    }
}


@Schema()
export class LocatorsSchema {
    @Prop({ required: true })
    context: string;

    @Prop()
    locators: locatorDetails[];

    @Prop({ required: false })
    team?: string;

    @Prop({ required: false })
    squad?: string;

}

export const LocatorSchema = SchemaFactory.createForClass(LocatorsSchema);
// Enforces the create-time identity {context, team} at the DB level, closing the race in
// LocatorService.addLocatorIfAbsent where two concurrent requests could both observe "no
// document yet" and both proceed to create one. NOTE: if the live collection already has
// duplicate {context, team} pairs, index creation will fail — verify/dedupe before deploying.
LocatorSchema.index({ context: 1, team: 1 }, { unique: true });
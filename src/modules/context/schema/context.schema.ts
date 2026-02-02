import { Prop, Schema, SchemaFactory } from "@nestjs/mongoose";

@Schema({ collection: 'contexts' })
export class ContextSchema {
    @Prop({ required: true, unique: true, trim: true })
    name: string;

    @Prop({ trim: true })
    description: string;

    @Prop({ default: true })
    isActive: boolean;

    @Prop({ default: Date.now })
    createdAt: Date;

    @Prop({ required: false })
    createdBy?: string;
     
    @Prop({ required: false })
    team?: string;

    @Prop({ required: false })
    squad?: string;
}
export type ContextDocument = ContextSchema & Document;
export const ContextSchemaDefinition = SchemaFactory.createForClass(ContextSchema);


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
}
export type ContextDocument = ContextSchema & Document;
export const ContextSchemaDefinition = SchemaFactory.createForClass(ContextSchema);


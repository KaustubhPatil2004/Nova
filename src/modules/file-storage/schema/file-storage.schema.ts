import { Prop, Schema, SchemaFactory } from "@nestjs/mongoose";

@Schema({ collection: "TestFiles" })
export class FileStorageSchema{
    @Prop({ required: true })
    fileName: string;
    @Prop({ required: true })
    fileId: string;
    @Prop({ required: true })
    uploadDate: Date;
    @Prop({ required: true })
    size: number;
    @Prop({required: true })
    actionId: string;
}

export type FileStorageDocument = FileStorageSchema & Document;
export const FileStorageModel = SchemaFactory.createForClass(FileStorageSchema);
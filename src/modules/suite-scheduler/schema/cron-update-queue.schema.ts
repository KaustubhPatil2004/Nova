import { Prop, Schema, SchemaFactory } from "@nestjs/mongoose";
import { Document } from "mongoose";

@Schema({ _id: false })
export class CronDetails {
    @Prop({ type: Boolean, default: false })
    enabled: boolean;
    @Prop({ type: String })
    cronExpression: string;
    @Prop({ type: String, default: 'Asia/Kolkata' })
    timezone: string;
}

export const CronDetailsSchema = SchemaFactory.createForClass(CronDetails);

@Schema({collection:"CronUpdateQueue"})
export class CronUpdateQueue {
    @Prop({type:String, required:true})
    updateServiceName: string; // e.g. TestSuiteService
    @Prop({type: String, required:true})
    updatedRecordId: string; // e.g. suiteId
    @Prop({type: Date, default: Date.now})
    createdAt: Date;
    @Prop({type: String, enum: ["PENDING", "IN_PROGRESS", "COMPLETED", "FAILED"], default: "PENDING"})
    status: string; // e.g. PENDING, IN_PROGRESS, COMPLETED, FAILED
    @Prop({type: CronDetailsSchema})
    cronDetails: CronDetails;
}

export type CronUpdateQueueDocument = CronUpdateQueue & Document & { _id: any };
export const CronUpdateQueueModel = SchemaFactory.createForClass(CronUpdateQueue);
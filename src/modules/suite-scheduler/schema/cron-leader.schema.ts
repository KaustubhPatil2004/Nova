import { Prop, Schema, SchemaFactory } from "@nestjs/mongoose";
import { Document } from "mongoose";


@Schema({ collection: "CronLeader" })
export class CronLeader {
    @Prop({ type: String, required: true, unique: true })
    cronLeaderName: string;
    @Prop({type: String})
    leaderId: string;
    @Prop({type: Date, default: Date.now})
    leaseExpiresAt: Date;
    @Prop({type: Date, default: Date.now})
    updatedAt: Date;
}

export type CronLeaderDocument = CronLeader & Document & { _id: any };
export const CronLeaderModel = SchemaFactory.createForClass(CronLeader);
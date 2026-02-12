import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';

export type UserDocument = User & Document;

export enum UserRole {
  ADMIN = 'ADMIN',
  USER = 'USER',
}

export interface TeamSquad {
  team: string;
  squad: string;
}

@Schema()
export class User {
  @Prop({ required: true })
  email: string;

  @Prop()
  username?: string;

  @Prop({ required: true })
  password: string;

  @Prop()
  firstName?: string;

  @Prop()
  lastName?: string;

  @Prop({ default: true })
  isActive: boolean;

  @Prop({ default: Date.now })
  createdAt: Date;

  // Legacy fields - kept for backward compatibility during migration
  @Prop()
  team?: string;

  @Prop()
  squad?: string;

  // New fields
  @Prop({ type: [{ team: String, squad: String }], default: [] })
  teams: TeamSquad[];

  @Prop({ type: String, enum: UserRole, default: UserRole.USER })
  role: UserRole;

  // Active/default team for the current session
  @Prop()
  activeTeam?: string;

  @Prop()
  activeSquad?: string;
}

export const UserSchema = SchemaFactory.createForClass(User);
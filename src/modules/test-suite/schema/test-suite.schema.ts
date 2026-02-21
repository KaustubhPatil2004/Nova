import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';

export type TestSuiteDocument = TestSuite & Document;

@Schema({ _id: false })
export class SuiteSchedule {
  @Prop({ type: Boolean, default: false })
  enabled: boolean;

  @Prop({ type: String })
  cronExpression?: string;

  @Prop({ type: String })
  timezone?: string;
}

export const SuiteScheduleSchema = SchemaFactory.createForClass(SuiteSchedule);

@Schema({ _id: false })
export class SuiteTestCase {
  @Prop({ type: String, required: true })
  testCaseId: string;

  @Prop({ type: Number, required: true })
  order: number;
}

export const SuiteTestCaseSchema = SchemaFactory.createForClass(SuiteTestCase);

@Schema({ collection: 'TestSuite', timestamps: true })
export class TestSuite {
  @Prop({ type: String, required: true, unique: true })
  suiteId: string;

  @Prop({ type: String, required: true })
  name: string;

  @Prop({ type: String })
  description?: string;

  @Prop({ type: [SuiteTestCaseSchema], default: [] })
  testCases: SuiteTestCase[];

  @Prop({ type: String, enum: ['SEQUENTIAL', 'PARALLEL'], default: 'SEQUENTIAL' })
  executionOrder: string;

  @Prop({ type: SuiteScheduleSchema, default: { enabled: false } })
  schedule: SuiteSchedule;

  @Prop({ type: String, enum: ['ACTIVE', 'INACTIVE', 'RUNNING'], default: 'ACTIVE' })
  status: string;

  @Prop({ type: Date })
  lastRunAt?: Date;

  @Prop({ type: String, enum: ['PASSED', 'FAILED', 'PARTIAL', 'CANCELLED'] })
  lastRunStatus?: string;

  @Prop({ type: String })
  team?: string;

  @Prop({ type: String })
  squad?: string;

  @Prop({ type: String })
  createdBy: string;

  @Prop({ type: String })
  modifiedBy?: string;

  @Prop({ type:[String]})
  recipients?: string[];
}

export const TestSuiteSchema = SchemaFactory.createForClass(TestSuite);

// Index for faster queries
TestSuiteSchema.index({ team: 1, squad: 1 });
TestSuiteSchema.index({ 'schedule.enabled': 1 });
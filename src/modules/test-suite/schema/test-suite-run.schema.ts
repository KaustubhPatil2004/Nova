import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';

export type TestSuiteRunDocument = TestSuiteRun & Document;

@Schema({ _id: false })
export class TestCaseResult {
  @Prop({ type: String, required: true })
  testCaseId: string;

  @Prop({ type: String })
  testName: string;

  @Prop({ type: Number })
  order: number;

  @Prop({ type: String, enum: ['PENDING', 'RUNNING', 'PASSED', 'FAILED', 'SKIPPED'] })
  status: string;

  @Prop({ type: String })
  executionId?: string;

  @Prop({ type: Date })
  startedAt?: Date;

  @Prop({ type: Date })
  completedAt?: Date;

  @Prop({ type: String })
  errorMessage?: string;
}

export const TestCaseResultSchema = SchemaFactory.createForClass(TestCaseResult);

@Schema({ collection: 'TestSuiteRun', timestamps: true })
export class TestSuiteRun {
  @Prop({ type: String, required: true, unique: true })
  runId: string;

  @Prop({ type: String, required: true })
  suiteId: string;

  @Prop({ type: String })
  buildId: string;

  @Prop({ type: String })
  suiteName: string;

  @Prop({ type: Number })
  pipelineRunId?: number;

  @Prop({ type: String })
  pipelineRunUrl?: string;

  @Prop({ type: String, enum: ['QUEUED', 'IN_PROGRESS', 'PASSED', 'FAILED', 'PARTIAL', 'CANCELLED'], default: 'QUEUED' })
  status: string;

  @Prop({ type: String, enum: ['MANUAL', 'SCHEDULED', 'CI_CD', 'CRON'], default: 'MANUAL' })
  trigger: string;

  @Prop({ type: String })
  triggeredBy: string;

  @Prop({ type: Date })
  startedAt?: Date;

  @Prop({ type: Date })
  completedAt?: Date;

  @Prop({ type: [TestCaseResultSchema], default: [] })
  testCaseResults: TestCaseResult[];

  @Prop({ type: Number })
  totalTestCases?: number;

  @Prop({ type: Number })
  passedCount?: number;

  @Prop({ type: Number })
  failedCount?: number;

  @Prop({ type: String })
  team?: string;

  @Prop({ type: String })
  squad?: string;
}

export const TestSuiteRunSchema = SchemaFactory.createForClass(TestSuiteRun);

// Indexes
TestSuiteRunSchema.index({ suiteId: 1, startedAt: -1 });
TestSuiteRunSchema.index({ team: 1, squad: 1 });
TestSuiteRunSchema.index({ status: 1 });
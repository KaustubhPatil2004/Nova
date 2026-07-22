import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';

export type SuiteRunTriggerDocument = SuiteRunTrigger & Document;

/**
 * Who asked for a suite run, and where its results should go.
 *
 * Why this exists: `runSuite` starts an Azure pipeline, and that pipeline boots a *separate*
 * NOVA process on the build agent which calls `/test-suites/:id/execute`. None of the caller's
 * context survives that hop — the agent only knows the suite id. Passing it through ADO
 * `templateParameters` would mean editing the shared pipeline YAML and getting the pipeline
 * definition updated *before* anyone could send the new parameters (ADO rejects undeclared
 * ones), which breaks every trigger during the rollout window.
 *
 * So the context is parked here instead, keyed on the ADO run id that `triggerPipeline`
 * returns — the same value the agent sees as `process.env.BUILD_BUILDID`. No YAML change, no
 * pipeline-definition change, and the payload can grow without touching either.
 *
 * Contains no secrets: the DeltaTest API key lives in NOVA's own config, never in a document.
 */
@Schema({ _id: false })
export class DeltaTestContext {
  /** DeltaTest milestone the run reports against. */
  @Prop({ type: Number })
  milestoneId?: number;

  /** Milestone environment ("UAT", "STAG", …) whose results get updated. */
  @Prop({ type: String })
  environment?: string;

  /** ADO area path of the squad — how DeltaTest finds the milestones to update. */
  @Prop({ type: String })
  areaPath?: string;

  /** The `tr_pipeline` row that triggered this, for traceability only. */
  @Prop({ type: Number })
  pipelineId?: number;
}

export const DeltaTestContextSchema = SchemaFactory.createForClass(DeltaTestContext);

@Schema({ collection: 'SuiteRunTrigger', timestamps: true })
export class SuiteRunTrigger {
  /** Azure DevOps run id returned by the trigger — equals BUILD_BUILDID on the agent. */
  @Prop({ type: String, required: true, index: true })
  adoRunId: string;

  @Prop({ type: String, required: true })
  suiteId: string;

  /** Who asked for the run. Only 'delta-test' currently causes a callback. */
  @Prop({ type: String, required: true })
  source: string;

  @Prop({ type: DeltaTestContextSchema })
  deltaTest?: DeltaTestContext;

  @Prop({ type: String })
  triggeredBy?: string;

  @Prop({ type: Date, default: Date.now })
  createdAt: Date;
}

export const SuiteRunTriggerSchema = SchemaFactory.createForClass(SuiteRunTrigger);

// One trigger per ADO run — a duplicate write would make the lookup ambiguous.
SuiteRunTriggerSchema.index({ adoRunId: 1 }, { unique: true });
// Self-cleaning after 30 days: these are short-lived routing hints, not history (the run
// itself is recorded in TestSuiteRun), so nothing needs them once the run has finished.
SuiteRunTriggerSchema.index({ createdAt: 1 }, { expireAfterSeconds: 60 * 60 * 24 * 30 });

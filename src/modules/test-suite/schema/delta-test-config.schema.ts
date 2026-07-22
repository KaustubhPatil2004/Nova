import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';

export type DeltaTestConfigDocument = DeltaTestConfig & Document;

/**
 * Where NOVA sends suite results, and the key it authenticates with.
 *
 * **Why this lives in Mongo rather than env.** The callback runs on the *build agent* — a
 * throwaway NOVA process the pipeline starts — so env-based config had to be threaded
 * through the `automation-nova` variable group into `test-suite-execution.yaml`. That has a
 * nasty failure mode: Azure Pipelines leaves an undefined `$(VAR)` as the **literal string**
 * `$(DELTATEST_BASE_URL)`, which is truthy, so a missing group variable looked "configured"
 * and produced a failed callback on every run. The agent already talks to this database, so
 * reading config from here removes the variable group from the path entirely.
 *
 * **Singleton.** Exactly one document, pinned by `key`. There is one DeltaTest to report to.
 *
 * **The API key is encrypted at rest** (`EncryptionService`, AES-256-GCM) and never returned
 * by the API — callers only ever learn *whether* one is set.
 */
@Schema({ collection: 'DeltaTestConfig', timestamps: true })
export class DeltaTestConfig {
  /** Pins the singleton. Always 'default'; unique so a race can't create a second row. */
  @Prop({ type: String, required: true, unique: true, default: 'default' })
  key: string;

  /** Cortex/DeltaTest API base url, e.g. https://cortex.example.com (no trailing slash). */
  @Prop({ type: String, default: '' })
  baseUrl: string;

  /** Cortex API key, encrypted. Never returned to a client. */
  @Prop({ type: String, default: '' })
  apiKeyEncrypted: string;

  /**
   * NOVA's own public web address, used to build the result links sent to DeltaTest.
   *
   * Separate from `baseUrl` (which points at DeltaTest) because these links are rendered to
   * a human in DeltaTest and must resolve in *their* browser — so it has to be NOVA's
   * externally reachable URL, not whatever host the backend happens to run on.
   */
  @Prop({ type: String, default: '' })
  novaWebUrl: string;

  /** Master switch — lets an admin pause reporting without discarding the credential. */
  @Prop({ type: Boolean, default: true })
  enabled: boolean;

  @Prop({ type: String })
  updatedBy?: string;
}

export const DeltaTestConfigSchema = SchemaFactory.createForClass(DeltaTestConfig);

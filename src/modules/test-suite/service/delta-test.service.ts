import { Injectable, Logger } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { EncryptionService } from 'src/common/test-executor/service/encryption.service';
import { DeltaTestConfig, DeltaTestConfigDocument } from '../schema/delta-test-config.schema';

/** One workflow outcome, as DeltaTest's webhook expects it. */
export interface DeltaTestWorkflowResult {
  workflowId: string;
  status: string;
  failureReason?: string;
}

export interface DeltaTestResultsPayload {
  areaPath: string;
  env: string;
  results: DeltaTestWorkflowResult[];
  runId?: string;
}

/** Resolved connection settings: base url + plaintext key, from wherever they live. */
interface ResolvedConfig {
  baseUrl: string;
  apiKey: string;
  enabled: boolean;
}

/**
 * Posts suite results back to DeltaTest.
 *
 * **Config comes from the database** (`DeltaTestConfig`, managed at Settings → DeltaTest by
 * an admin), falling back to `DELTATEST_BASE_URL` / `DELTATEST_API_KEY` env vars so existing
 * deployments keep working through the switchover. DB wins when a base url is stored there.
 *
 * **Gated and non-throwing by design.** Unconfigured (or `enabled: false`) is a no-op, so an
 * install that doesn't use the integration behaves exactly as before. Every failure is logged
 * and swallowed: a suite run must never fail because a downstream reporting call did — the
 * run itself has already been recorded by then.
 *
 * The API key is stored encrypted, decrypted only here, sent as a header, and never logged
 * or persisted into a run/trigger document.
 */
@Injectable()
export class DeltaTestService {
  private readonly logger = new Logger(DeltaTestService.name);

  constructor(
    @InjectModel(DeltaTestConfig.name)
    private readonly configModel: Model<DeltaTestConfigDocument>,
    private readonly encryptionService: EncryptionService,
  ) {}

  /**
   * Reject an Azure Pipelines macro that was never substituted.
   *
   * An undefined `$(VAR)` is left as literal text rather than an empty string, so a missing
   * variable-group entry would otherwise read as "configured" and produce a guaranteed-failing
   * callback on every single run. Treat it as unset.
   */
  private clean(value: string | undefined | null): string {
    const v = (value || '').trim();
    return v.startsWith('$(') ? '' : v;
  }

  /** DB config first, env second. Never throws — resolution failure means "not configured". */
  private async resolve(): Promise<ResolvedConfig> {
    const envConfig: ResolvedConfig = {
      baseUrl: this.clean(process.env.DELTATEST_BASE_URL).replace(/\/$/, ''),
      apiKey: this.clean(process.env.DELTATEST_API_KEY),
      enabled: true,
    };
    try {
      const doc = await this.configModel.findOne({ key: 'default' }).exec();
      const baseUrl = this.clean(doc?.baseUrl).replace(/\/$/, '');
      if (!doc || !baseUrl) return envConfig;

      let apiKey = '';
      if (doc.apiKeyEncrypted) {
        try {
          apiKey = this.encryptionService.decrypt(doc.apiKeyEncrypted);
        } catch {
          // A key encrypted under a different JWT_SECRET can't be recovered — say so
          // plainly rather than silently falling back to a stale env key.
          this.logger.error(
            'Stored DeltaTest API key could not be decrypted (JWT_SECRET may have changed). ' +
              'Re-save it at Settings → DeltaTest.',
          );
          return { baseUrl, apiKey: '', enabled: doc.enabled !== false };
        }
      }
      return { baseUrl, apiKey, enabled: doc.enabled !== false };
    } catch (error: any) {
      this.logger.error(`Could not read DeltaTest config from DB: ${error?.message ?? error}`);
      return envConfig;
    }
  }

  /** True when base url + API key are available and reporting is enabled. */
  async isConfigured(): Promise<boolean> {
    const c = await this.resolve();
    return Boolean(c.baseUrl && c.apiKey && c.enabled);
  }

  /** Non-secret status for the admin screen: never exposes the key itself. */
  async getStatus(): Promise<{
    baseUrl: string;
    isApiKeyConfigured: boolean;
    enabled: boolean;
    isConfigured: boolean;
    source: 'database' | 'environment' | 'none';
  }> {
    const doc = await this.configModel.findOne({ key: 'default' }).exec().catch(() => null);
    const dbBaseUrl = this.clean(doc?.baseUrl);
    const c = await this.resolve();
    return {
      baseUrl: c.baseUrl,
      isApiKeyConfigured: Boolean(c.apiKey),
      enabled: c.enabled,
      isConfigured: Boolean(c.baseUrl && c.apiKey && c.enabled),
      source: dbBaseUrl ? 'database' : c.baseUrl ? 'environment' : 'none',
    };
  }

  /** Save base url / API key / enabled. Only the fields provided are changed. */
  async saveConfig(
    input: { baseUrl?: string; apiKey?: string; enabled?: boolean },
    updatedBy?: string,
  ): Promise<void> {
    const update: Record<string, unknown> = { updatedBy };
    if (input.baseUrl !== undefined) update.baseUrl = input.baseUrl.trim().replace(/\/$/, '');
    if (input.enabled !== undefined) update.enabled = input.enabled;
    // An omitted apiKey keeps the stored one; an explicit "" clears it. That's what lets an
    // admin edit the base url without re-typing a secret the UI can never read back.
    if (input.apiKey !== undefined) {
      update.apiKeyEncrypted = input.apiKey ? this.encryptionService.encrypt(input.apiKey) : '';
    }
    await this.configModel.updateOne(
      { key: 'default' },
      { $set: update, $setOnInsert: { key: 'default' } },
      { upsert: true },
    );
  }

  /** Forget the stored API key, leaving the base url in place. */
  async clearApiKey(updatedBy?: string): Promise<void> {
    await this.configModel.updateOne(
      { key: 'default' },
      { $set: { apiKeyEncrypted: '', updatedBy } },
    );
  }

  /**
   * Send workflow results for a completed run. Returns true only when DeltaTest accepted
   * them; false (never a throw) for "not configured", a rejection, or a network error.
   */
  async sendResults(payload: DeltaTestResultsPayload): Promise<boolean> {
    const config = await this.resolve();
    if (!config.baseUrl || !config.apiKey) {
      this.logger.debug('DeltaTest integration not configured — skipping result callback');
      return false;
    }
    if (!config.enabled) {
      this.logger.log('DeltaTest reporting is disabled — skipping result callback');
      return false;
    }
    if (!payload.areaPath || !payload.env) {
      this.logger.warn('DeltaTest callback skipped: missing areaPath or env in trigger context');
      return false;
    }
    if (payload.results.length === 0) {
      this.logger.log('DeltaTest callback skipped: no test case in this suite has a workflowId');
      return false;
    }

    const timeoutMs = Number(process.env.DELTATEST_TIMEOUT_MS || 30000);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const response = await fetch(`${config.baseUrl}/deltatest/pipelines/webhook/nova-results`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-api-key': config.apiKey,
        },
        body: JSON.stringify({
          areaPath: payload.areaPath,
          env: payload.env,
          runId: payload.runId,
          results: payload.results,
        }),
        signal: controller.signal,
      });

      if (!response.ok) {
        // Body is not echoed: it can restate the request, and this runs on a build agent
        // whose logs are published as a pipeline artifact.
        this.logger.error(`DeltaTest rejected the results callback (HTTP ${response.status})`);
        return false;
      }
      this.logger.log(
        `DeltaTest results posted for ${payload.results.length} workflow(s) ` +
          `[area=${payload.areaPath}, env=${payload.env}]`,
      );
      return true;
    } catch (error: any) {
      this.logger.error(`DeltaTest results callback failed: ${error?.message ?? error}`);
      return false;
    } finally {
      clearTimeout(timer);
    }
  }
}

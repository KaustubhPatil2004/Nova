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
  /** Deep link to this work flow's execution report in NOVA. */
  resultUrl?: string;
}

export interface DeltaTestResultsPayload {
  areaPath: string;
  env: string;
  results: DeltaTestWorkflowResult[];
  runId?: string;
  /** Deep link to the whole suite run in NOVA — the same for every result in the batch. */
  suiteResultUrl?: string;
  suiteName?: string;
}

/** Resolved connection settings: base url + plaintext key, from wherever they live. */
interface ResolvedConfig {
  baseUrl: string;
  apiKey: string;
  novaWebUrl: string;
  enabled: boolean;
}

/**
 * Fallback for NOVA's public address when nothing is configured — the value the suite-report
 * email has always hardcoded, so links keep working exactly as they do today.
 */
const DEFAULT_NOVA_WEB_URL = 'https://nova.healthrx.co.in';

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
    const envNovaWebUrl =
      this.clean(process.env.NOVA_WEB_URL).replace(/\/$/, '') || DEFAULT_NOVA_WEB_URL;
    const envConfig: ResolvedConfig = {
      baseUrl: this.clean(process.env.DELTATEST_BASE_URL).replace(/\/$/, ''),
      apiKey: this.clean(process.env.DELTATEST_API_KEY),
      novaWebUrl: envNovaWebUrl,
      enabled: true,
    };
    try {
      const doc = await this.configModel.findOne({ key: 'default' }).exec();
      const baseUrl = this.clean(doc?.baseUrl).replace(/\/$/, '');
      // The web url is resolved independently of baseUrl: an admin may set only one of them,
      // and a stored link base should still be honoured while credentials come from env.
      const novaWebUrl = this.clean(doc?.novaWebUrl).replace(/\/$/, '') || envNovaWebUrl;
      if (!doc || !baseUrl) return { ...envConfig, novaWebUrl };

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
          return { baseUrl, apiKey: '', novaWebUrl, enabled: doc.enabled !== false };
        }
      }
      return { baseUrl, apiKey, novaWebUrl, enabled: doc.enabled !== false };
    } catch (error: any) {
      this.logger.error(`Could not read DeltaTest config from DB: ${error?.message ?? error}`);
      return envConfig;
    }
  }

  /** NOVA's public web base, for building result links. Never empty (falls back). */
  async getNovaWebUrl(): Promise<string> {
    return (await this.resolve()).novaWebUrl;
  }

  /** True when base url + API key are available and reporting is enabled. */
  async isConfigured(): Promise<boolean> {
    const c = await this.resolve();
    return Boolean(c.baseUrl && c.apiKey && c.enabled);
  }

  /** Non-secret status for the admin screen: never exposes the key itself. */
  async getStatus(): Promise<{
    baseUrl: string;
    novaWebUrl: string;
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
      novaWebUrl: c.novaWebUrl,
      isApiKeyConfigured: Boolean(c.apiKey),
      enabled: c.enabled,
      isConfigured: Boolean(c.baseUrl && c.apiKey && c.enabled),
      source: dbBaseUrl ? 'database' : c.baseUrl ? 'environment' : 'none',
    };
  }

  /** Save base url / web url / API key / enabled. Only the fields provided are changed. */
  async saveConfig(
    input: { baseUrl?: string; novaWebUrl?: string; apiKey?: string; enabled?: boolean },
    updatedBy?: string,
  ): Promise<void> {
    const update: Record<string, unknown> = { updatedBy };
    if (input.baseUrl !== undefined) update.baseUrl = input.baseUrl.trim().replace(/\/$/, '');
    if (input.novaWebUrl !== undefined)
      update.novaWebUrl = input.novaWebUrl.trim().replace(/\/$/, '');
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

    const url = `${config.baseUrl}/deltatest/pipelines/webhook/nova-results`;
    const requestBody = {
      areaPath: payload.areaPath,
      env: payload.env,
      runId: payload.runId,
      suiteName: payload.suiteName,
      suiteResultUrl: payload.suiteResultUrl,
      results: payload.results,
    };
    const requestBodyJson = JSON.stringify(requestBody);

    // Full request diagnostics. The API key is deliberately NOT logged — headers are shown
    // with the key redacted, since these logs are published as a pipeline artifact.
    this.logger.log(
      `DeltaTest callback → POST ${url}\n` +
        `  config source base url: ${config.baseUrl} (web url: ${config.novaWebUrl})\n` +
        `  headers: ${JSON.stringify({ 'Content-Type': 'application/json', 'x-api-key': '***redacted***' })}\n` +
        `  body: ${requestBodyJson}`,
    );

    try {
      const response = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-api-key': config.apiKey,
        },
        body: requestBodyJson,
        signal: controller.signal,
      });

      // Read the response body once, as text, so it can be logged whether or not the call
      // succeeded and regardless of whether DeltaTest returns JSON or plain text.
      const responseText = await response.text().catch(() => '<unreadable response body>');

      if (!response.ok) {
        this.logger.error(
          `DeltaTest rejected the results callback: HTTP ${response.status} ${response.statusText}\n` +
            `  url: ${url}\n` +
            `  response body: ${responseText}`,
        );
        return false;
      }

      this.logger.log(
        `DeltaTest results posted for ${payload.results.length} workflow(s) ` +
          `[area=${payload.areaPath}, env=${payload.env}] — HTTP ${response.status}\n` +
          `  response body: ${responseText}`,
      );
      return true;
    } catch (error: any) {
      // `fetch` surfaces a generic "fetch failed"; the real reason (ENOTFOUND / ECONNREFUSED /
      // ETIMEDOUT / cert error) lives on `error.cause`. Log both, plus the url we tried to
      // reach, so a network/DNS problem on the build agent is diagnosable from the pipeline log.
      const cause = error?.cause;
      const causeDetail = cause
        ? ` (cause: ${cause.code ?? ''} ${cause.message ?? cause})`.trimEnd()
        : '';
      this.logger.error(
        `DeltaTest results callback to ${url} failed: ${error?.message ?? error}${causeDetail}\n` +
          `  body sent: ${requestBodyJson}`,
      );
      return false;
    } finally {
      clearTimeout(timer);
    }
  }
}

import { Injectable, NotFoundException, ConflictException, BadRequestException, HttpException, HttpStatus } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { TestSuite, TestSuiteDocument } from '../schema/test-suite.schema';
import { TestSuiteRun, TestSuiteRunDocument } from '../schema/test-suite-run.schema';
import { CreateSuiteDto, SuiteScheduleDto } from '../dtos/create-suite.dto';
import { UpdateSuiteDto } from '../dtos/update-suite.dto';
import { JwtPayload } from 'src/auth/jwt-payload.interface';
import { AccessControlService } from 'src/common/test-executor/service/access-control.service';
import { TestCaseService } from 'src/modules/test-case/service/test-case.service';
import { AzurePipelineService } from 'src/common/test-executor/service/azure-pipeline.service';
import { MailService } from 'src/modules/mail/service/mail.service';
import { TemplateDataDto } from 'src/modules/mail/dtos/template-data.dto';
import { CronUpdateQueue } from 'src/modules/suite-scheduler/schema/cron-update-queue.schema';
import { TestReportService } from 'src/modules/test-reports/service/test-report.service';
import { ReportingArcBody } from 'src/modules/test-reports/dtos/arc-report.dto';
import { SuiteRunTrigger, SuiteRunTriggerDocument } from '../schema/suite-run-trigger.schema';
import { TriggerSuiteDto } from '../dtos/trigger-suite.dto';
import { DeltaTestService, DeltaTestWorkflowResult } from './delta-test.service';

/** The only `source` that currently causes a result callback (see DeltaTestService). */
const DELTA_TEST_SOURCE = 'delta-test';

@Injectable()
export class TestSuiteService {
  constructor(
    @InjectModel(TestSuite.name) private suiteModel: Model<TestSuiteDocument>,
    @InjectModel(TestSuiteRun.name) private suiteRunModel: Model<TestSuiteRunDocument>,
    @InjectModel(CronUpdateQueue.name) private cronUpdateQueueModel: Model<CronUpdateQueue>,
    @InjectModel(SuiteRunTrigger.name) private suiteRunTriggerModel: Model<SuiteRunTriggerDocument>,
    private readonly accessControlService: AccessControlService,
    private readonly testCaseService: TestCaseService,
    private readonly azurePipelineService: AzurePipelineService,
    private readonly mailService: MailService,
    private readonly testReportService: TestReportService,
    private readonly deltaTestService: DeltaTestService,
  ) { }

  async createSuite(dto: CreateSuiteDto, jwtPayload: JwtPayload): Promise<TestSuiteDocument> {
    const { team, squad } = this.accessControlService.getActiveTeamSquad(jwtPayload);
    const teamFilter = this.accessControlService.getTeamFilter(jwtPayload);

    const existing = await this.suiteModel.findOne({
      name: dto.name,
      ...teamFilter,
    });

    if (existing) {
      throw new ConflictException(`Suite with name "${dto.name}" already exists`);
    }

    // Validate test cases exist
    await this.validateTestCases(dto.testCases.map(tc => tc.testCaseId), jwtPayload);

    // Generate suite ID
    const suiteId = this.generateSuiteId(dto.name);

    const suite = new this.suiteModel({
      suiteId,
      name: dto.name,
      description: dto.description,
      testCases: dto.testCases,
      executionOrder: dto.executionOrder || 'SEQUENTIAL',
      schedule: dto.schedule || { enabled: false },
      status: 'ACTIVE',
      team,
      squad,
      createdBy: jwtPayload.email,
      recipients: jwtPayload.email ? [jwtPayload.email] : [],
    });

    return suite.save();
  }

  /**
   * Get all suites (team-filtered)
   */
  async getAllSuites(jwtPayload: JwtPayload): Promise<TestSuiteDocument[]> {
    const teamFilter = this.accessControlService.getTeamFilter(jwtPayload);
    return this.suiteModel
      .find(teamFilter)
      .sort({ createdAt: -1 })
      .exec();
  }

  /**
   * Get all suites (team-filtered)
   */
  async getAllSuitesForCron(): Promise<TestSuiteDocument[]> {
    return this.suiteModel
      .find()
      .sort({ createdAt: -1 })
      .exec();
  }

  /**
   * Get suite by ID
   */
  async getSuiteById(id: string, jwtPayload: JwtPayload, isForCron: boolean = false): Promise<TestSuiteDocument> {
    const teamFilter = isForCron ? {} : this.accessControlService.getTeamFilter(jwtPayload);
    const suite = await this.suiteModel.findOne({ _id: id, ...teamFilter }).exec();

    if (!suite) {
      throw new NotFoundException(`Suite with ID "${id}" not found`);
    }
    return suite;
  }

  /**
   * Update a suite
   */
  async updateSuite(id: string, dto: UpdateSuiteDto, jwtPayload: JwtPayload): Promise<TestSuiteDocument> {
    const suite = await this.getSuiteById(id, jwtPayload);

    // Validate test cases if provided
    if (dto.testCases) {
      await this.validateTestCases(dto.testCases.map(tc => tc.testCaseId), jwtPayload);
    }

    // Check for name conflict if name is being updated
    if (dto.name && dto.name !== suite.name) {
      const teamFilter = this.accessControlService.getTeamFilter(jwtPayload);
      const existing = await this.suiteModel.findOne({
        name: dto.name,
        suiteId: { $ne: suite.suiteId },
        ...teamFilter,
      });

      if (existing) {
        throw new ConflictException(`Suite with name "${dto.name}" already exists`);
      }
    }

    Object.assign(suite, {
      ...dto,
      modifiedBy: jwtPayload.email,
    });

    return suite.save();
  }

  /**
   * Delete a suite
   */
  async deleteSuite(id: string, jwtPayload: JwtPayload): Promise<void> {
    const suite = await this.getSuiteById(id, jwtPayload);

    if (suite.status === 'RUNNING') {
      throw new BadRequestException('Cannot delete a suite that is currently running');
    }
    await this.suiteModel.deleteOne({ _id: id }).exec();
  }

  /**
   * Execute a suite (manual trigger)
   */
  async executeSuite(id: string, jwtPayload: JwtPayload, triggerType: 'MANUAL' | 'CRON' = 'MANUAL'): Promise<{ runId: string; message: string }> {
    const suite = await this.getSuiteById(id, jwtPayload);

    if (suite.status === 'RUNNING') {
      throw new BadRequestException('Suite is already running');
    }

    if (suite.testCases.length === 0) {
      throw new BadRequestException('Suite has no test cases to execute');
    }

    // Create run record
    const runId = `SR-${id}-${Date.now()}`;

    // Fetch test case names
    const testCaseResults = await Promise.all(
      suite.testCases.map(async (tc) => {
        const testCase = await this.testCaseService.getTestCaseById(tc.testCaseId, jwtPayload).catch(() => null);
        return {
          testCaseId: testCase ? testCase._id.toString() : tc.testCaseId,
          testName: testCase?.testName || 'Unknown',
          order: tc.order,
          status: 'PENDING' as 'PENDING' | 'IN_PROGRESS' | 'PASSED' | 'FAILED',
          actions: testCase ? testCase.actions : [],
          executionId: "",
          // Carried through so a DeltaTest-triggered run can report each result against the
          // DeltaTest workflow it is linked to. Undefined for unlinked test cases.
          workflowId: testCase?.workflowId,
          errorMessage: undefined as string | undefined,
        };
      })
    );

    let run = new this.suiteRunModel({
      runId,
      suiteId: id,
      suiteName: suite.name,
      status: 'QUEUED',
      trigger: triggerType,
      triggeredBy: jwtPayload.email,
      testCaseResults,
      totalTestCases: suite.testCases.length,
      passedCount: 0,
      failedCount: 0,
      team: suite.team,
      squad: suite.squad,
    });

    run = await run.save();

    // Update suite status
    suite.status = 'RUNNING';
    await suite.save();

    if (suite.executionOrder === 'PARALLEL') {
      // Execute test cases in parallel
      const threshold = 8; // Max parallel executions
      const executionTasks = testCaseResults.map(tc => async () => {
        const testCaseForExecution = {
          testId: tc.testCaseId,
          testName: tc.testName,
          executionId: `EXEC-${tc.testCaseId}-${Date.now()}`,
          actions: tc.actions,
        }
        
        // ✅ FIX: Assert as any to bypass local watch-mode cache mismatch
        const executionResult: any = await this.testCaseService.executeTestCase(testCaseForExecution, jwtPayload);
        console.log(`Test Execution Id: ${testCaseForExecution.executionId}`);

        // TestCaseService.executeTestCase() already translates BaseExecutor's 'SUCCESS'/'FAILED'
        // into 'PASSED'/'FAILED' (see TestExecutorService.executeTestCase) before it gets here —
        // comparing against 'SUCCESS' can never match, which made every test case report FAILED
        // regardless of actual outcome.
        tc.status = executionResult?.status === 'PASSED' ? 'PASSED' : 'FAILED';
        tc.executionId = testCaseForExecution.executionId;
        tc.errorMessage = executionResult?.errorDetails?.errorMessage;
        return tc;
      });

      // Control concurrency
      const parallelBatches: (() => Promise<any>)[][] = [];
      for (let i = 0; i < executionTasks.length; i += threshold) {
        parallelBatches.push(executionTasks.slice(i, i + threshold));
      }

      for (const batch of parallelBatches) {
        await Promise.all(batch.map(task => task()));
      }
      run.failedCount = testCaseResults.filter(r => r.status === 'FAILED').length;
      run.passedCount = testCaseResults.filter(r => r.status === 'PASSED').length;
    }
    else {
      // Execute test cases sequentially
      for (const tc of testCaseResults) {
        const testCaseForExecution = {
          testId: tc.testCaseId,
          testName: tc.testName,
          executionId: `EXEC-${tc.testCaseId}-${Date.now()}`,
          actions: tc.actions,
        }
        
        // ✅ FIX: Assert as any to bypass local watch-mode cache mismatch
        const executionResult: any = await this.testCaseService.executeTestCase(testCaseForExecution, jwtPayload);
        console.log(`Test Execution Id: ${testCaseForExecution.executionId}`);

        // TestCaseService.executeTestCase() already translates BaseExecutor's 'SUCCESS'/'FAILED'
        // into 'PASSED'/'FAILED' (see TestExecutorService.executeTestCase) before it gets here —
        // comparing against 'SUCCESS' can never match, which made every test case report FAILED
        // regardless of actual outcome.
        tc.status = executionResult?.status === 'PASSED' ? 'PASSED' : 'FAILED';
        tc.executionId = testCaseForExecution.executionId;
        tc.errorMessage = executionResult?.errorDetails?.errorMessage;

        if (tc.status === 'FAILED') {
          run.failedCount = run.failedCount ? run.failedCount + 1 : 1;
        } else {
          run.passedCount = run.passedCount ? run.passedCount + 1 : 1;
        }
      }
    }

    run.status = run.failedCount === 0 ? 'PASSED' : (run.passedCount === 0 ? 'FAILED' : 'PARTIAL');
    run.completedAt = new Date();
    run.testCaseResults = testCaseResults;
    run.buildId = process.env.BUILD_BUILDID || 'LOCAL_EXECUTION';
    await run.save();

    suite.status = 'ACTIVE';
    suite.lastRunAt = new Date();
    suite.lastRunStatus = run.status;
    await suite.save();

    // Report back to whoever triggered this run, BEFORE the mail/Reporting-Arc block.
    // Placement is deliberate: both of those throw an HttpException on failure and abort
    // the rest of this method, so a callback placed after them would be silently skipped
    // whenever the mail service is down. This call can neither throw nor be skipped.
    await this.notifyExternalTrigger(run, testCaseResults);

    const mailData: TemplateDataDto = {
      suiteName: suite.name,
      buildId: run.buildId,
      status: run.status,
      passed: run.passedCount || 0,
      failed: run.failedCount || 0,
      toRecipients: suite.recipients?.join(',') || '',
      triggerType: run.trigger,
      team: suite.team || '',
      squad: suite.squad || '',
      detailedReportUrl: `https://nova.healthrx.co.in/suite-execution/${suite._id}?runId=${run.runId}`,
      testCases: run.testCaseResults.map(tc => ({
        name: tc.testName,
        status: tc.status,
        reportUrl: `https://nova.healthrx.co.in/test-reports/${tc.testCaseId}?executionId=${tc.executionId}`,
      })),
    }
    
    let company = 'BFHL';
    if (suite.team?.toLocaleLowerCase().includes('vidal') || suite.squad?.toLocaleLowerCase().includes('vidal')) {
      company = 'Vidal';
    }
    const isSfdc = suite.team?.toLocaleLowerCase().includes('sfdc');
    const testDate = new Date(Date.now() + 6 * 60 * 60 * 1000);
    const reportingArcBody: ReportingArcBody = {
      test_date: testDate,
      environment: "UAT",
      team_name: isSfdc ? "SFDC" : suite.team || "No_team_found",
      squad_name: isSfdc ? "SFDC-" + suite.name : suite.squad || "No_squad_found",
      suite_name: suite.name,
      total_tc: suite.testCases.length,
      total_pass_tc: run.passedCount || 0,
      total_failed_tc: run.failedCount || 0,
      skipped_tc: suite.testCases.length - ((run.passedCount || 0) + (run.failedCount || 0)),
      azure_link: `https://dev.azure.com/BFHL/eBH/_build/results?buildId=${run.buildId}`,
      source: "web",
      company: company
    }
    
    // Mail/ARC are notification and reporting side-channels, not the suite result — the real
    // result is already saved (run.save()/suite.save() above) and already delivered via
    // notifyExternalTrigger(). Fire-and-forget: the caller shouldn't wait on these (mail alone
    // can take up to ~30s across 3 retries) when the real result is already known. The .catch()
    // below is required, not optional — retryOperation rejects after exhausting retries, and an
    // unhandled rejection on an unawaited promise would crash the process on modern Node.
    Promise.allSettled([
      this.retryOperation(
        () => this.mailService.sendSuiteReport(mailData),
        3,     // max 3 attempts
        10000, // 10 seconds between retries
        'SendSuiteReport'
      ),
      this.testReportService.reportingArcFunc(reportingArcBody),
    ]).then(([mailResult, arcResult]) => {
      if (mailResult.status === 'rejected') {
        console.log("Send Mail API failed after 3 attempts:", mailResult.reason);
      }
      if (arcResult.status === 'rejected') {
        console.log("Reporting Arc API failed : ", arcResult.reason);
      } else if (arcResult.value?.success === false) {
        // reportingArcFunc never rejects — it always resolves, wrapping failures as
        // { success: false, message }. Check that shape too, not just rejection, or ARC
        // outages at this call site go unnoticed (it does already log internally via its own
        // logger, but this keeps the two checks here symmetric and visible in the same place).
        console.log("Reporting Arc API failed : ", arcResult.value.message);
      }
    }).catch(error => {
      console.log("Unexpected error in suite notification handling:", error);
    });

    return {
      runId,
      message: `Suite execution started with run ID: ${runId}`,
    };
  }

  /**
   * Look up who triggered this run and, if it was DeltaTest, report the results back.
   *
   * Correlation is by ADO run id: `runSuite` stored the trigger context keyed on the id the
   * pipeline trigger returned, and this method runs on the build agent where that same id
   * is `BUILD_BUILDID` (already stamped onto `run.buildId` above). A locally executed run
   * has no such id and simply finds nothing.
   *
   * Never throws — see the call site for why that matters.
   */
  private async notifyExternalTrigger(
    run: TestSuiteRunDocument,
    testCaseResults: {
      workflowId?: string;
      status: string;
      errorMessage?: string;
      testCaseId?: string;
      executionId?: string;
    }[],
  ): Promise<void> {
    try {
      // to be uncommented 
      if (!run.buildId || run.buildId === 'LOCAL_EXECUTION') return;
      // to be removed
      // run.buildId="2213818";
      const trigger = await this.suiteRunTriggerModel.findOne({ adoRunId: run.buildId }).exec();
      if (!trigger || trigger.source !== DELTA_TEST_SOURCE) return;

      // Result links let a DeltaTest user jump straight from a milestone status to the NOVA
      // run that produced it, instead of having to hunt for it by name and timestamp.
      const webUrl = (await this.deltaTestService.getNovaWebUrl()).replace(/\/$/, '');
      const suiteResultUrl = `${webUrl}/suite-execution/${run.suiteId}?runId=${run.runId}`;

      // Only test cases actually linked to a DeltaTest workflow are reportable.
      const results: DeltaTestWorkflowResult[] = testCaseResults
        .filter(tc => (tc.workflowId || '').trim())
        .map(tc => ({
          workflowId: (tc.workflowId as string).trim(),
          status: tc.status,
          failureReason: tc.status === 'FAILED' ? tc.errorMessage : undefined,
          // Per-work-flow report — more precise than the suite link, which is also sent.
          resultUrl: tc.testCaseId
            ? `${webUrl}/test-reports/${tc.testCaseId}?executionId=${tc.executionId ?? ''}`
            : undefined,
        }));

      if (results.length === 0) {
        console.log('DeltaTest callback skipped: no test case in this suite has a workflowId');
        return;
      }

      // Guard against reporting a harness failure as a wall of genuine test failures: a run
      // where nothing passed is far more often a broken environment than N real defects, and
      // these results overwrite milestone statuses that a human then has to undo by hand.
      // if (results.every(r => r.status === 'FAILED')) {
      //   console.warn(
      //     `DeltaTest callback skipped: all ${results.length} test case(s) reported FAILED, ` +
      //     'which usually indicates an execution/environment problem rather than real failures. ' +
      //     'Review the run before reporting it.',
      //   );
      //   return;
      // }

      await this.deltaTestService.sendResults({
        areaPath: trigger.deltaTest?.areaPath || '',
        env: trigger.deltaTest?.environment || '',
        runId: run.buildId,
        suiteName: run.suiteName,
        suiteResultUrl,
        results,
      });
    } catch (error: any) {
      // A reporting failure must never fail the suite run that already completed.
      console.error('External trigger notification failed:', error?.message ?? error);
    }
  }

  async runSuite(
    id: string,
    jwtPayload: JwtPayload,
    triggerType: 'MANUAL' | 'CRON' = 'MANUAL',
    trigger?: TriggerSuiteDto,
  ): Promise<{ runId: string; message: string }> {
    const suite = await this.getSuiteById(id, jwtPayload, triggerType === 'CRON');

    if (suite.status === 'RUNNING') {
      throw new BadRequestException('Suite is already running');
    }

    if (suite.testCases.length === 0) {
      throw new BadRequestException('Suite has no test cases to execute');
    }

    const azureResponse = await this.azurePipelineService.triggerPipeline(id, triggerType);
    console.log('Azure Pipeline Response:', azureResponse.pipelineId);

    // Unlike mail/ARC above, this isn't a side-channel — if the pipeline never actually
    // triggered (missing/expired AZURE_PAT, Azure returning its sign-in page instead of a
    // run, etc.), nothing has happened yet and the caller needs to know that, not receive a
    // fabricated "Execution started" response with a blank run ID.
    if (!azureResponse.pipelineId) {
      throw new HttpException(azureResponse.message, HttpStatus.FAILED_DEPENDENCY);
    }

    // Park the caller's routing context so the build agent can find it later. Only written
    // for an external source — a body-less call from the UI or cron stores nothing and
    // behaves exactly as it did before. Best-effort: failing to record the context must not
    // fail a pipeline that has already been triggered.
    if (trigger?.source && azureResponse.pipelineId) {
      try {
        await this.suiteRunTriggerModel.updateOne(
          { adoRunId: azureResponse.pipelineId },
          {
            $set: {
              suiteId: id,
              source: trigger.source,
              deltaTest: trigger.context,
              triggeredBy: jwtPayload?.email,
            },
            $setOnInsert: { createdAt: new Date() },
          },
          { upsert: true },
        );
      } catch (error: any) {
        console.error('Failed to record suite run trigger context:', error?.message ?? error);
      }
    }
    // to be removed
    // Only for local testing: execute the suite immediately after the Azure trigger returns, so the rest of the code can be tested without waiting for a webhook.
    // this.executeSuite(id, jwtPayload, triggerType).catch(err => {
    //   console.error('Suite execution failed after Azure trigger:', err?.message ?? err);
    // });

    return {
      runId: azureResponse.pipelineId,
      message: `Execution started with run ID: ${azureResponse.pipelineId}`,
    };
  }

  /**
   * Get run history for a suite
   */
  async getSuiteRuns(suiteId: string, jwtPayload: JwtPayload, limit = 20): Promise<TestSuiteRunDocument[]> {
    await this.getSuiteById(suiteId, jwtPayload); // Verify access

    return this.suiteRunModel
      .find({ suiteId })
      .sort({ startedAt: 1 })
      .limit(limit)
      .exec();
  }

  /**
   * Get specific run details
   */
  async getRunById(suiteId: string, runId: string, jwtPayload: JwtPayload): Promise<TestSuiteRunDocument> {
    await this.getSuiteById(suiteId, jwtPayload); // Verify access

    const run = await this.suiteRunModel.findOne({ runId, suiteId }).exec();
    if (!run) {
      throw new NotFoundException(`Run with ID "${runId}" not found`);
    }
    return run;
  }

  /**
   * Update run status (called by pipeline webhook or polling)
   */
  async updateRunStatus(
    runId: string,
    status: string,
    testCaseResults?: { testCaseId: string; status: string; executionId?: string; errorMessage?: string }[],
  ): Promise<TestSuiteRunDocument> {
    const run = await this.suiteRunModel.findOne({ runId }).exec();

    if (!run) {
      throw new NotFoundException(`Run with ID "${runId}" not found`);
    }

    run.status = status;

    if (testCaseResults) {
      for (const result of testCaseResults) {
        const tcResult = run.testCaseResults.find(tc => tc.testCaseId === result.testCaseId);
        if (tcResult) {
          tcResult.status = result.status;
          tcResult.executionId = result.executionId;
          tcResult.errorMessage = result.errorMessage;
          if (result.status !== 'PENDING' && result.status !== 'RUNNING' && !tcResult.completedAt) {
            tcResult.completedAt = new Date();
          }
        }
      }

      // Calculate counts
      run.passedCount = run.testCaseResults.filter(tc => tc.status === 'PASSED').length;
      run.failedCount = run.testCaseResults.filter(tc => tc.status === 'FAILED').length;
    }

    if (['PASSED', 'FAILED', 'PARTIAL', 'CANCELLED'].includes(status)) {
      run.completedAt = new Date();

      // Update suite status back to ACTIVE
      await this.suiteModel.updateOne(
        { suiteId: run.suiteId },
        {
          $set: {
            status: 'ACTIVE',
            lastRunAt: new Date(),
            lastRunStatus: status,
          },
        },
      );
    }
    return run.save();
  }

  /**
   * Validate test cases exist and user has access
   */
  private async validateTestCases(testCaseIds: string[], jwtPayload: JwtPayload): Promise<void> {
    for (const testCaseId of testCaseIds) {
      try {
        const testCase = await this.testCaseService.getTestCaseById(testCaseId, jwtPayload);
        if (!testCase) {
          throw new NotFoundException(`Test case with ID "${testCaseId}" not found or inaccessible`);
        }
      } catch {
        throw new BadRequestException(`Test case "${testCaseId}" not found or inaccessible`);
      }
    }
  }

  /**
   * Generate suite ID
   */
  private generateSuiteId(name: string): string {
    const sanitized = name.toUpperCase().replace(/[^A-Z0-9]/g, '-').substring(0, 20);
    return `TS-${sanitized}-${Date.now()}`;
  }

  private validateEmail(email: string): boolean {
    const re = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    return re.test(email);
  }

  /*
  * Add recipients to suite run results (for notifications)
  */
  async addRecipients(suiteId: string, emails: string[], jwtPayload: JwtPayload) {
    const suite = await this.getSuiteById(suiteId, jwtPayload);
    const validEmails = emails.filter(email => this.validateEmail(email));
    if (validEmails.length === 0) {
      throw new BadRequestException('No valid email addresses provided');
    }
    suite.recipients = Array.from(new Set([...(suite.recipients || []), ...validEmails]));
    await suite.save();
  }

  async removeRecipients(suiteId: string, emails: string[], jwtPayload: JwtPayload) {
    const suite = await this.getSuiteById(suiteId, jwtPayload);
    const validEmails = emails.filter(email => this.validateEmail(email));
    if (validEmails.length === 0) {
      throw new BadRequestException('No valid email addresses provided');
    }
    suite.recipients = (suite.recipients || []).filter(email => !validEmails.includes(email));
    await suite.save();
  }

  async setCronSchedule(suiteId: string, scheduleDto: SuiteScheduleDto, jwtPayload: JwtPayload) {
    const suite = await this.getSuiteById(suiteId, jwtPayload);
    suite.schedule = {
      enabled: scheduleDto.enabled,
      cronExpression: scheduleDto.cronExpression,
      timezone: scheduleDto.timezone,
    };
    await suite.save();
    await this.cronUpdateQueueModel.findOneAndUpdate(
      {
        updateServiceName: 'TestSuiteService',
        updatedRecordId: suiteId,
      },
      {
        $set: {
          cronDetails: {
            enabled: scheduleDto.enabled,
            cronExpression: scheduleDto.cronExpression,
            timezone: scheduleDto.timezone,
          },
          updatedAt: new Date(),
        },
        $setOnInsert: {
          createdAt: new Date(),
        }
      },
      {
        upsert: true,
        new: true,
      }
    );
  }

  private async retryOperation<T>(
    operation: () => Promise<T>,
    retries: number = 3,
    delayMs: number = 10000,
    operationName: string = 'Operation'
  ): Promise<T> {
    let lastError: any;
    for (let attempt = 1; attempt <= retries; attempt++) {
      try {
        return await operation();
      } catch (error : any) {
        lastError = error;
        console.log(`${operationName} failed on attempt ${attempt}/${retries}:`, error.message);
        if (attempt === retries) break;
        console.log(`Retrying in ${delayMs}ms...`);
        await new Promise(resolve => setTimeout(resolve, delayMs));
      }
    }
    // ✅ TypeScript now knows this function always returns T or throws
    throw lastError;
  }
}
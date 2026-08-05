import { Injectable, OnModuleInit } from "@nestjs/common";
import { InjectModel } from "@nestjs/mongoose";
import { Model } from "mongoose";
import { TestSuiteService } from "src/modules/test-suite/service/test-suite.service";
import { CronLeader, CronLeaderDocument } from "../schema/cron-leader.schema";
import { randomUUID } from "crypto";
import { Interval, SchedulerRegistry } from "@nestjs/schedule";
import { CronJob } from 'cron';
import { JwtPayload } from "src/auth/jwt-payload.interface";
import { CronUpdateQueue, CronUpdateQueueDocument } from "../schema/cron-update-queue.schema";

@Injectable()
export class ScheduleLoaderService implements OnModuleInit {
    private readonly cronLeaderId = randomUUID();
    private isLeader = false;
    private prevLeaderStatus = false;
    private readonly LEASE_DURATION = 600000; // 10 minutes

    constructor(
        @InjectModel(CronLeader.name) private cronLeaderModel: Model<CronLeaderDocument>,
        @InjectModel(CronUpdateQueue.name) private cronUpdateQueueModel: Model<CronUpdateQueueDocument>,
        private readonly testSuiteService: TestSuiteService,
        private readonly schedulerRegistry: SchedulerRegistry,
    ) { }

    async onModuleInit() {
        await this.tryAndAcquireLeadership();
    }

    @Interval(300000) // every 5 minutes
    async maintainLeadership() {
        await this.tryAndAcquireLeadership();
    }

    async tryAndAcquireLeadership(): Promise<void> {
        console.log(`Attempting to acquire leadership for cron jobs... (${this.cronLeaderId})`);
        const now = new Date();
        const leaseExpiresAt = new Date(now.getTime() + this.LEASE_DURATION);
        try {
            const result = await this.cronLeaderModel.findOneAndUpdate(
                {
                    cronLeaderName: 'SUITE_CRON_LEADER',
                    $or: [
                        { leaseExpiresAt: { $lt: now } },   // Lease expired
                        { leaderId: this.cronLeaderId }       // Already leader
                    ]
                },
                {
                    $set: {
                        leaderId: this.cronLeaderId,
                        leaseExpiresAt,
                        updatedAt: now
                    },
                    $setOnInsert: {
                        cronLeaderName: 'SUITE_CRON_LEADER'
                    }
                },
                {
                    upsert: true,
                    returnDocument: 'after'
                }
            );
            if (result.leaderId === this.cronLeaderId) {
                if (this.isLeader && this.prevLeaderStatus) {
                    const updatedRecords = await this.cronUpdateQueueModel.find({ status: "PENDING" }).exec();
                    console.log(`Processing ${updatedRecords.length} pending cron updates...`);
                    for (const record of updatedRecords) {
                        try {
                            const { updateServiceName, updatedRecordId, cronDetails } = record;
                            if (updateServiceName === "TestSuiteService") {
                                const suite = await this.testSuiteService.getSuiteById(updatedRecordId, {} as JwtPayload, true);
                                if (suite && suite.schedule?.enabled && suite.schedule.cronExpression) {
                                    await this.updateCronJob(`suite-cron-${suite.suiteId}`, suite.schedule.cronExpression, async () => {
                                        if (!this.isLeader) return;
                                        try {
                                            console.log(`Executing scheduled suite: ${suite.name} (${suite.suiteId})`);
                                            console.log(`Suite ID: ${suite._id}`);
                                            await this.testSuiteService.runSuite(suite._id as any, {} as JwtPayload, 'CRON');
                                        } catch (error : any) {
                                            console.error(`Failed to execute suite ${suite.suiteId}:`, error);
                                        }
                                    }, suite.schedule.timezone || 'Asia/Kolkata');
                                    record.status = "COMPLETED";
                                    await record.deleteOne();
                                } else {
                                    this.removeCronJob(`suite-cron-${updatedRecordId}`);
                                    await record.deleteOne();
                                }
                            }
                        } catch (error : any) {
                            console.error(`Error processing cron update for ${record.updateServiceName} with ID ${record.updatedRecordId}:`, error);
                            record.status = "FAILED";
                            await record.save();
                        }
                    }
                }
                if (!this.isLeader) {
                    console.log('✅ Became Leader, loading cron jobs...');
                    this.isLeader = true;
                    await this.cronUpdateQueueModel.deleteMany({ status: "PENDING" }).exec();
                    await this.registerAllCronJobs();
                }
            } else {
                if (this.isLeader) {
                    console.log('❌ Lost Leadership');
                    this.isLeader = false;
                    this.unregisterAllCronJobs();
                }
            }
            this.prevLeaderStatus = this.isLeader;
        } catch (error : any) {
            if(error.code === 11000) {
                console.error('Duplicate key error during leadership acquisition');
            } else {
                console.error('Error during leadership acquisition:', error);
            }
        }
    }

    private async addCronJob(jobName: string, cronExpression: string, callback: () => Promise<void>, timezone: string = 'Asia/Kolkata') {
        if (this.schedulerRegistry.doesExist('cron', jobName)) {
            return;
        }
        const job = new CronJob(cronExpression, async () => { await callback(); }, null, true, timezone);
        this.schedulerRegistry.addCronJob(jobName, job);
        job.start();
        console.log(`Cron job ${jobName} added with expression ${cronExpression}`);
    }

    private removeCronJob(jobName: string) {
        if (this.schedulerRegistry.doesExist('cron', jobName)) {
            this.schedulerRegistry.deleteCronJob(jobName);
            console.log(`Cron removed: ${jobName}`);
        }
    }

    private async updateCronJob(jobName: string, cronExpression: string, callback: () => Promise<void>, timezone: string = 'Asia/Kolkata') {
        this.removeCronJob(jobName);
        this.addCronJob(jobName, cronExpression, callback, timezone);
    }

    private async registerAllCronJobs() {
        const allSuites = await this.testSuiteService.getAllSuitesForCron();
        allSuites.forEach(suite => {
            if (suite.schedule?.enabled && suite.schedule.cronExpression) {
                this.addCronJob(`suite-cron-${suite.suiteId}`, suite.schedule.cronExpression, async () => {
                    if (!this.isLeader) return;
                    try {
                        console.log(`Executing scheduled suite: ${suite.name} (${suite.suiteId})`);
                        console.log(`Suite ID: ${suite._id}`);
                        await this.testSuiteService.runSuite(suite._id as any, {} as JwtPayload, 'CRON');
                    } catch (error : any) {
                        console.error(`Failed to execute suite ${suite.suiteId}:`, error);
                    }
                }
                    , suite.schedule.timezone || 'Asia/Kolkata');
            }
        });
    }

    private async unregisterAllCronJobs() {
        const jobNames = this.schedulerRegistry.getCronJobs();
        jobNames.forEach((_, name) => {
            if (name.startsWith('suite-cron-')) {
                this.removeCronJob(name);
            }
        });
    }
}

/**
 * Base executor class responsible for executing test cases using Playwright.
 * Handles browser initialization, test step execution, and cleanup operations.
 * 
 * @example
 * ```typescript
 * const executor = new BaseExecutor(testCase, locatorService, actionUtils);
 * await executor.executeTestCase();
 * ```
 */
import { Injectable } from "@nestjs/common";
import type { testCaseInterface } from "../interfaces/test-case.interface";
import { PlaywrightStep } from "src/modules/test-actions/schema/playwright-step.schema";
import { LocatorService } from "src/modules/locators/services/locator.service";
import { LocatorDocument } from "src/modules/locators/schema/locators.schema";
import { LocatorNotFoundError, PlaywrightActionNotFoundError, TestActionNotFoundError } from "../exceptions/execution.error";
import { stepExecutor } from "../utils/executor.utils";
import { Browser, BrowserContext, chromium, Page } from "playwright";
import { ActionUtils } from "../utils/action.utils";
import { ExecutorConfig } from "../interfaces/executor.interface";
import { TestActionsService } from "src/modules/test-actions/services/test-actions.service";


@Injectable()
export class BaseExecutor {

    private browsers: Browser;
    private contexts: BrowserContext;
    private pages: Page;
    private actionUtils: ActionUtils;

    constructor(
        private readonly testCase: testCaseInterface,
        private readonly locatorService: LocatorService,
        private readonly testActionService: TestActionsService
    ) { }

    async executeTestCase(): Promise<void> {
        const executorConfig: ExecutorConfig = {
            headless: false,
            slowMo: 50,
            recordVideo: true,
            videoDir: `test-results/${this.testCase.executionId}/videos/`,
            timeout: 60000
        };
        this.testCase.executionId = this.testCase.executionId || `tx-${this.testCase.testName}-exec-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
        const page: Page = await this.initializeBrowser(executorConfig, this.testCase.executionId);
        this.actionUtils = new ActionUtils();
        for (const actionDetails of this.testCase.actions) {
            // Get action details from TestActionsService
            const action = await this.testActionService.getTestActionById(actionDetails.actionId);
            if (!action) {
                throw new TestActionNotFoundError(`Test Action action with ID "${actionDetails.actionId}" not found`, actionDetails.actionId, this.testCase.testName);
            }
            const locators = await this.locatorService.findLocatorsByContext(action.context);
            if (!locators) {
                throw new LocatorNotFoundError(`No locators found for context: ${action.context}`, action.context, this.testCase.testName);
            }
            for (const step of action.steps) {
                const result = await this.executeStep(page, step, locators);
            }
        }
    }

    async executeStep(page: Page, step: PlaywrightStep, locators: LocatorDocument): Promise<any> {
        const playwrightAction = step.action.toLowerCase();
        const locatorName = step.parameters?.locator;
        const url = step.parameters?.url;
        const value = step.parameters?.value;

        try {
            switch (playwrightAction) {
                case 'go to url':
                    await page.goto(url);
                    break;
                case 'fill input field':
                    await stepExecutor(page, this.getLocatorsByName(locators, locatorName), this.actionUtils.fill, value);
                    break;
                case 'click element':
                    await stepExecutor(page, this.getLocatorsByName(locators, locatorName), this.actionUtils.click);
                    break;
                default:
                    throw new PlaywrightActionNotFoundError(`Playwright action "${step.action}" not found`, step.action, this.testCase.testName);
            }
        } catch (error) {
            console.error(`Error executing step "${step.action}":`, error);
            this.closeBrowser();
            throw error;
        }
    }


    private async initializeBrowser(config: ExecutorConfig, executionId: string): Promise<Page> {

        // Launch browser
        const browser = await chromium.launch({
            headless: config.headless ?? process.env.NODE_ENV === 'production',
            args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-web-security'],
            timeout: config.timeout ?? 30000
        });

        // Create context
        const context = await browser.newContext({
            viewport: config.viewport || { width: 1920, height: 1080 },
            recordVideo: config.recordVideo ? {
                dir: `test-results/${executionId}/videos/`
            } : undefined,
            ignoreHTTPSErrors: true,
            permissions: ['clipboard-read', 'clipboard-write']
        });

        // Create page
        const page = await context.newPage();

        // Set up page listeners
        this.setupPageListeners(page, executionId);

        // Store references for cleanup
        this.browsers = browser;
        this.contexts = context;
        this.pages = page;

        return page;
    }
    async closeBrowser(): Promise<void> {
        try {
            if (this.pages && !this.pages.isClosed()) {
                await this.pages.close();
            }
            if (this.contexts) {
                await this.contexts.close();
            }
            if (this.browsers) {
                await this.browsers.close();
            }
        } catch (error) {
            console.error('Error closing browser resources:', error);
        }
    }

    setupPageListeners(page, executionId) {

    }

    getLocatorsByName(data: LocatorDocument, locatorName: string): any[] {
        if (!data?.locators) return [];

        return data.locators
            .filter(item => item.locatorName === locatorName)
            .flatMap(item => item.locators);
    }


}
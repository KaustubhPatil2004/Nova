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
import { PlaywrightStep, StepParameter } from "src/modules/test-actions/schema/playwright-step.schema";
import { LocatorService } from "src/modules/locators/services/locator.service";
import { LocatorNotFoundError, PlaywrightActionNotFoundError, TestActionNotFoundError } from "../exceptions/execution.error";
import { stepExecutor } from "../utils/executor.utils";
import { Browser, BrowserContext, chromium, Page } from "playwright";
import { ActionUtils } from "../utils/action.utils";
import { ExecutionContext, ExecutorConfig, OutputVariables, PreviousStatementResult } from "../interfaces/executor.interface";
import { TestActionsService } from "src/modules/test-actions/services/test-actions.service";
import { AssertionUtils } from "../utils/assertion.utils";
import { WaitUtils } from "../utils/wait.utils";
import { ViewportUtils } from "../utils/viewport.utils";
import { ScreenshotUtils } from "../utils/screenshot.utils";
import { ErrorDetails } from "src/modules/test-reports/schema/test-execution-log.schema";
import { CommonUtils } from "../utils/common.utils";
import { InterpreterService } from "../service/interpreter.service";
import { ApiService } from "src/modules/api/services/api.service";
import { APIUtils } from "../utils/api.utils";
import { JSFunctionUtils } from "../utils/JsFunction.utils";
import { TestActionDocument, TestActionParameter } from "src/modules/test-actions/schema/test-actions.schema";
import { WebSocket } from 'ws';
import { FileStorageService } from "src/modules/file-storage/service/file-storage.service";
import { GlobalPropertiesService } from "src/modules/resources/service/global-properties.service";
import { JwtPayload } from "src/auth/jwt-payload.interface";

@Injectable()
export class BaseExecutor {

    private browsers!: Browser;
    private contexts!: BrowserContext;
    private pages: Map<string, Page> = new Map();
    private pageHistory: string[] = [];
    private currentPageName: string = 'DEFAULT';
    private actionUtils!: ActionUtils;
    private assertionUtils!: AssertionUtils;
    private waitUtils!: WaitUtils;
    private viewportUtils!: ViewportUtils;
    private screenshotUtils!: ScreenshotUtils;
    private isDebugMode: boolean = false;
    private outputVariables: OutputVariables[] = [];

    constructor(
        private readonly testCase: testCaseInterface,
        private readonly locatorService: LocatorService,
        private readonly testActionService: TestActionsService,
        private readonly interpreterService: InterpreterService,
        private readonly testApiService: ApiService,
        private readonly fileStorageService: FileStorageService,
        private readonly globalPropertiesService: GlobalPropertiesService,
    ) { }

    async getTestCase(): Promise<testCaseInterface> {
        return this.testCase;
    }

    async getOutputVariables(): Promise<OutputVariables[]> {
        return this.outputVariables;
    }

    async executeTestCase(jwtPayload: JwtPayload, existingPage?: Page, webSocketClient?: WebSocket): Promise<{ status: string, errorDetails?: ErrorDetails, viewportChanged?: { width: number; height: number } }> {
        const executorConfig: ExecutorConfig = {
            headless: false,
            slowMo: 50,
            recordVideo: true,
            videoDir: `test-results/${this.testCase.executionId}/videos/`,
            timeout: 60000
        };
        this.testCase.executionId = this.testCase.executionId || `tx-${this.testCase.testName}-exec-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
        const page: Page = existingPage || await this.initializeBrowser(executorConfig, this.testCase.executionId);

        this.actionUtils = new ActionUtils();
        this.assertionUtils = new AssertionUtils();
        this.waitUtils = new WaitUtils();
        this.viewportUtils = new ViewportUtils();
        this.screenshotUtils = new ScreenshotUtils();
        let currentAction: string = "Not Started";
        let currentStep: number = 0;
        let lastViewportChanged: { width: number; height: number } | undefined;
        try {
            for (const actionDetails of this.testCase.actions) {
                const localVariables: { [key: string]: string } = {};
                // Get action details from TestActionsService
                currentAction = actionDetails.actionId;
                const action = await this.testActionService.getTestActionById(actionDetails.actionId, jwtPayload);
                if (!action) {
                    throw new TestActionNotFoundError(`Test Action action with ID "${actionDetails.actionId}" not found`, actionDetails.actionId, this.testCase.testName);
                }
                const locators = await this.locatorService.findLocatorsByContext(action.context, jwtPayload);
                currentStep = 0;
                const executionContext: ExecutionContext = {
                    page: page,
                    locators: locators,
                    executionId: this.testCase.executionId,
                    testCaseParameter: actionDetails.parameters?.map(parameter => {
                        if (parameter.outputParameterActionId) {
                            console.log(`[OUTPUT PARAM] Looking for actionId: "${parameter.outputParameterActionId}", variableName split: "${parameter.value?.split("->")[1]}", raw value: "${parameter.value}"`);
                            // console.log(`[OUTPUT PARAM] Available outputVariables:`, this.outputVariables);
                            const variableNameFromValue = parameter.value?.split("->")[1]?.trim();

                            // 1. Exact match
                            let outputParamValue = this.outputVariables.find(
                                varObj => varObj.actionId === parameter.outputParameterActionId
                                    && varObj.variableName.trim() === variableNameFromValue
                            );
                            // 2. Case-insensitive match
                            if (!outputParamValue && variableNameFromValue) {
                                outputParamValue = this.outputVariables.find(
                                    varObj => varObj.actionId === parameter.outputParameterActionId
                                        && varObj.variableName.trim().toLowerCase() === variableNameFromValue.toLowerCase()
                                );
                            }
                            // 3. Match by parameter name directly
                            if (!outputParamValue) {
                                outputParamValue = this.outputVariables.find(
                                    varObj => varObj.actionId === parameter.outputParameterActionId
                                        && varObj.variableName.trim().toLowerCase() === parameter.name.trim().toLowerCase()
                                );
                            }
                            // console.log(`[OUTPUT PARAM] Found:`, outputParamValue);
                            // ✅ Only overwrite if found — don't erase original reference
                            if (outputParamValue) {
                                parameter.value = outputParamValue.value;
                            }
                        }
                        return parameter;
                    }),
                    actionParameters: action.parameters,
                    localVariables: localVariables,
                    actionContext: action.context,
                    globalProperties: await this.globalPropertiesService.getDecryptedGlobalProperties(action.team),
                    actionId: actionDetails.actionId,
                    actionName: action.actionName
                };
                // 🔍 Debug log to verify globalProperties are loaded
                console.log(`[DEBUG] testAction.team: "${action?.team}"`);
                // console.log(`[DEBUG] globalProperties loaded:`, executionContext.globalProperties);

                let previousStatementResult: PreviousStatementResult = {} as PreviousStatementResult;
                if (webSocketClient && webSocketClient.readyState === WebSocket.OPEN) {
                    webSocketClient.send(JSON.stringify({
                        type: 'actionExecutionStarted',
                        message: `Starting execution of action (${currentAction})`,
                        actionId: currentAction,
                        success: true
                    }));
                }
                for (const step of action.steps) {
                    try {
                        const result = await this.interpreterService.interpret(step, executionContext, this, previousStatementResult, webSocketClient);
                        previousStatementResult = { stepType: step.stepType, statementType: step.statementType, conditionResult: result.success };
                        if (result.viewportChanged) {
                            lastViewportChanged = result.viewportChanged;
                        }

                        // Hard-stop if a step fails during full execution
                        if (!result.success && (step.stepType !== "STATEMENT" || result.error)) {
                            throw new Error(result.error?.message || `Critical failure on step ${step.stepOrder}`);
                        }
                    } catch (stepError: any) {
                        return {
                            status: 'FAILED',
                            viewportChanged: lastViewportChanged,
                            errorDetails: {
                                failedStepNo: step.stepOrder,
                                failedAction: currentAction,
                                errorMessage: stepError.message,
                                screenshotBase64: stepError.screenshotBase64
                            }
                        }
                    }
                    currentStep++;
                }
                if (webSocketClient && webSocketClient.readyState === WebSocket.OPEN) {
                    webSocketClient.send(JSON.stringify({
                        type: 'actionExecuted',
                        message: `Action (${currentAction}) executed successfully`,
                        actionId: currentAction,
                        outputVariables: this.outputVariables,
                        localVariables: localVariables,
                        success: true
                    }));
                }
            }
        } catch (error: any) {
            console.error(`Error during test case execution:`, error);
            if (webSocketClient && webSocketClient.readyState === WebSocket.OPEN) {
                webSocketClient.send(JSON.stringify({
                    type: 'testCaseExecuted',
                    message: `Test case (${this.testCase.testId || "Unnamed Test Case"}) execution failed`,
                    success: false,
                    error: {
                        errorMessage: error.message,
                        failedAction: currentAction,
                        failedStepNo: currentStep
                    },
                    actionId: currentAction
                }));
            }
            return {
                status: 'FAILED',
                viewportChanged: lastViewportChanged,
                errorDetails: {
                    errorMessage: error.message,
                    failedAction: currentAction,
                    failedStepNo: currentStep
                }
            };
        }
        return {
            status: 'SUCCESS',
            viewportChanged: lastViewportChanged
        }
    }

    // ...existing code...
    async runSingleStep(page: Page, step: PlaywrightStep, actionContext: string, actionId: string, testCaseParameters: TestActionParameter[], webSocketClient: WebSocket, localVariables: { [key: string]: string }, jwtPayload: JwtPayload, previousStatementResult?: PreviousStatementResult): Promise<any> {
        this.actionUtils = new ActionUtils();
        this.assertionUtils = new AssertionUtils();
        this.waitUtils = new WaitUtils();
        this.viewportUtils = new ViewportUtils();
        this.screenshotUtils = new ScreenshotUtils();
        this.contexts = page.context();
        if (this.pages.size === 0) {
            this.pages.set('DEFAULT', page);
            this.pageHistory.push('DEFAULT');
            this.currentPageName = 'DEFAULT';
        }
        const testAction: TestActionDocument | null = await this.testActionService.getTestActionById(actionId, jwtPayload);
        if (!testAction) {
            throw new TestActionNotFoundError(
                `Test Action action with ID "${actionId}" not found`,
                actionId,
                this.testCase.testName
            );
        }
        const locators = await this.locatorService.findLocatorsByContext(actionContext || testAction?.context || "", jwtPayload);
        this.isDebugMode = true;
        const executionContext: ExecutionContext = {
            page: page,
            locators: locators,
            executionId: this.testCase.executionId,
            testCaseParameter: testCaseParameters,
            actionParameters: testAction ? testAction.parameters : [],
            localVariables: localVariables,
            actionContext: actionContext || testAction?.context || "",
            globalProperties: testAction ? await this.globalPropertiesService.getDecryptedGlobalProperties(testAction.team) : [],
            actionId: testAction?.id || "",
            actionName: testAction?.actionName || "",
            outputVariables: this.outputVariables, // ✅ Pass outputVariables
        };
        try {
            const result = await this.interpreterService.interpret(step, executionContext, this, previousStatementResult || {} as PreviousStatementResult, webSocketClient);

            // Hard-stop if interpret fails but didn't throw
            if (!result.success && (step.stepType !== "STATEMENT" || result.error)) {
                throw new Error(result.error?.message || `Execution failed at step ${step.stepOrder}`);
            }

            console.log(`Step execution result: `, result);
            return {
                ...result,
                localVariables: executionContext.localVariables,
                outputVariables: this.outputVariables,
                updatedPage: executionContext.page,
                currentPageName: this.currentPageName,
                allPages: this.listPages(),
                pageHistory: this.pageHistory,
                // ✅ Let the caller (gateway) thread this into the next step, so IF/ELSE_IF/ELSE
                // siblings executed one step at a time still see the real preceding condition result
                previousStatementResult: { stepType: step.stepType, statementType: step.statementType, conditionResult: result.success } as PreviousStatementResult,
            };
        } catch (error: any) {
            throw error; // This throws to the gateway, which we just fixed above!
        }
    }
    // ...existing code...

    async executeStep(step: PlaywrightStep, executionContext: ExecutionContext): Promise<any> {
        const { page, locators, executionId, testCaseParameter, actionParameters, localVariables, actionContext } = executionContext;
        const actionId = step.actionId;
        const stepNumber: number = step.stepOrder;
        try {
            await page.waitForLoadState('load', { timeout: 30000 });
        } catch (error: any) {
            console.log('Navigation wait timeout or page already loaded');
        }

        // Helper function to resolve parameter value
        const resolveParameterValue = (param: StepParameter): string => {
            const paramValue = param.value || "";

            if (param.type.toUpperCase() === 'CUSTOM') {
                return paramValue;
            }

            if (param.type.toUpperCase() === 'GLOBAL') {
                const globalProps = executionContext.globalProperties || [];
                const globalEntry = globalProps.find(gp => gp.globalProperty === paramValue);
                const resolvedValue = globalEntry?.value ?? paramValue;
                console.log(`[GLOBAL] Resolving key: "${paramValue}" → value: "${resolvedValue}"`);
                return resolvedValue;
            }

            if (param.type.toUpperCase() === 'PARAMETER') {
                const testCaseParam = executionContext.testCaseParameter?.find(
                    (p: any) => p.name === paramValue
                );
                console.log(`[PARAMETER] Resolving key: "${paramValue}" → testCaseParam:`, testCaseParam);

                if (testCaseParam) {
                    // ✅ Handle outputParameterActionId resolution
                    if (testCaseParam.outputParameterActionId) {
                        const rawVariableName = testCaseParam.value?.split("->")[1]?.trim() || testCaseParam.name;

                        // 1. Exact match
                        let outputVar = this.outputVariables.find(
                            varObj => varObj.actionId === testCaseParam.outputParameterActionId
                                && varObj.variableName.trim() === rawVariableName
                        );
                        // 2. Case-insensitive match
                        if (!outputVar) {
                            outputVar = this.outputVariables.find(
                                varObj => varObj.actionId === testCaseParam.outputParameterActionId
                                    && varObj.variableName.trim().toLowerCase() === rawVariableName.toLowerCase()
                            );
                        }
                        // 3. Match by param name directly
                        if (!outputVar) {
                            outputVar = this.outputVariables.find(
                                varObj => varObj.actionId === testCaseParam.outputParameterActionId
                                    && varObj.variableName.trim().toLowerCase() === testCaseParam.name.trim().toLowerCase()
                            );
                        }
                        console.log(`[PARAMETER→OUTPUT] Found outputVar:`, outputVar);
                        // ✅ Use !== undefined to allow falsy values like "" or "0"
                        if (outputVar !== undefined) return outputVar.value;
                    }

                    const testCaseParamValue = testCaseParam.value ?? "";

                    if (testCaseParam.type?.toUpperCase() === 'GLOBAL') {
                        const globalProps = executionContext.globalProperties || [];
                        const globalEntry = globalProps.find(gp => gp.globalProperty === testCaseParamValue);
                        const resolvedValue = globalEntry?.value ?? testCaseParamValue;
                        console.log(`[PARAMETER→GLOBAL] Resolving key: "${testCaseParamValue}" → value: "${resolvedValue}"`);
                        return resolvedValue;
                    }

                    // ✅ Fallback: try to resolve from globalProperties by globalProperty name
                    const globalProps = executionContext.globalProperties || [];
                    const globalEntry = globalProps.find(gp => gp.globalProperty === testCaseParamValue);
                    if (globalEntry) {
                        console.log(`[PARAMETER→GLOBAL fallback] Resolving key: "${testCaseParamValue}" → value: "${globalEntry.value}"`);
                        return globalEntry.value ?? testCaseParamValue;
                    }

                    // ✅ NEW: If testCaseParamValue is empty, check outputVariables by param name
                    if (!testCaseParamValue) {
                        const outputVarByName = this.outputVariables.find(
                            varObj => varObj.variableName.trim().toLowerCase() === paramValue.trim().toLowerCase()
                        );
                        if (outputVarByName !== undefined) {
                            console.log(`[PARAMETER→OUTPUT by name] Found: "${paramValue}" → "${outputVarByName.value}"`);
                            return outputVarByName.value;
                        }
                        const localVarKey = Object.keys(localVariables || {}).find(
                            key => key.trim().toLowerCase() === paramValue.trim().toLowerCase()
                        );
                        if (localVarKey !== undefined) {
                            console.log(`[PARAMETER→LOCAL by name] Found: "${paramValue}" → "${localVariables![localVarKey]}"`);
                            return localVariables![localVarKey];
                        }
                    }

                    return testCaseParamValue;
                }

                // ✅ testCaseParam not found — check localVariables (variables set by previous steps)
                const localVarKey = Object.keys(localVariables || {}).find(key => key.trim() === paramValue.trim());
                if (localVarKey !== undefined && localVariables![localVarKey] !== "") {
                    console.log(`[PARAMETER→LOCAL] Found in localVariables: "${paramValue}" → "${localVariables![localVarKey]}"`);
                    return localVariables![localVarKey];
                }

                // ✅ check outputVariables (cross-step variables)
                const outputVar = this.outputVariables.find(varObj => varObj.variableName.trim() === paramValue.trim());
                if (outputVar !== undefined) {
                    console.log(`[PARAMETER→OUTPUT fallback] Found in outputVariables: "${paramValue}" → "${outputVar.value}"`);
                    return outputVar.value;
                }

                // ✅ testCaseParam not found at all — this param name might itself be a global property key
                // (e.g. Run Step mode, where there is no real test case / testCaseParameter list)
                const globalEntry = (executionContext.globalProperties || []).find(gp => gp.globalProperty === paramValue);
                if (globalEntry) {
                    console.log(`[PARAMETER→GLOBAL direct] Found: "${paramValue}" → "${globalEntry.value}"`);
                    return globalEntry.value ?? paramValue;
                }

                return paramValue;
            }

            // Fallback
            return CommonUtils.getParameterValue(param, executionContext) ?? paramValue;
        };

        // Helper function to get parameter by name
        const getParam = (paramName: string): string => {
            const param = step.parameters?.find(p => p.name === paramName);
            if (!param) return '';

            // ✅ Removed 'stringToConcat' from bypass list — needs variable resolution
            return (paramName === 'locator' || paramName === 'variableName')
                ? param.value || ''
                : resolveParameterValue(param);
        };

        // Helper function to get numeric parameter
        const getNumericParam = (paramName: string): number => {
            const value = getParam(paramName);
            return Number(value) || 0;
        };

        // Extract all parameters using helper functions - much cleaner!
        const params = {
            locator: getParam('locator'),
            path: getParam('path'),
            url: getParam('url'),
            value: getParam('value'),
            key: getParam('key'),
            text: getParam('text'),
            title: getParam('title'),
            timeout: getNumericParam('timeout'),
            duration: getParam('duration'),
            api: getParam('api'),
            variableName: getParam('variableName'),
            apiName: getParam('apiName'),
            string: getParam('string'),
            delimiter: getParam('delimiter'),
            format: getParam('format'),
            days: getParam('days'),
            hours: getParam('hours'),
            minutes: getParam('minutes'),
            seconds: getParam('seconds'),
            valueToAdd: getParam('valueToAdd'),
            fileName: getParam('fileName'),
            stringToConcat: getParam('stringToConcat'),
            option: getParam('option'),
            pageName: getParam('pageName'),
            x: getParam('x'),
            y: getParam('y'),
        };

        params.value = await APIUtils.parseApiResponse(params.value, executionContext);
        params.option = await APIUtils.parseApiResponse(params.option, executionContext);
        let isOutputParameter = CommonUtils.isOutputParameter(executionContext.actionParameters || [], params.variableName);

        if (params.locator && !locators) {
            throw new LocatorNotFoundError(`No locators found for context required by action "${actionId}"`, params.locator, this.testCase.testName);
        }

        try {
            switch (actionId) {
                case 'NAV_001': // Navigate to URL
                    const targetUrl = params.url || params.value;
                    console.log(`[NAV_001] Executing navigation sequence to endpoint: "${targetUrl}"`);

                    if (!targetUrl) {
                        throw new Error("Navigation action failed: No target URL parameter string supplied.");
                    }

                    const navResponse = await page.goto(targetUrl);
                    if (navResponse && targetUrl.includes('frontdoor.jsp')) {
                        // Status/statusText only — the response body for an SSO endpoint can carry
                        // session tokens or identity data and must not land in persistent logs.
                        console.log(`[NAV_001] SSO response status: ${navResponse.status()} ${navResponse.statusText()}`);
                    }
                    break;
                case 'NAV_002': // Reload Page
                    try {
                        await page.reload({ waitUntil: 'load' });
                        await page.waitForLoadState('networkidle', { timeout: 30000 });
                    } catch (e) {
                        console.log('Page reload timeout or page already loaded');
                    }
                    break;
                case 'MOU_001': // Click Element
                    await stepExecutor(page, CommonUtils.getLocatorsByName(locators!, params.locator), this.actionUtils.click.bind(this.actionUtils));
                    break;
                case 'MOU_002': // Double Click Element
                    await stepExecutor(page, CommonUtils.getLocatorsByName(locators!, params.locator), this.actionUtils.doubleClick.bind(this.actionUtils));
                    break;
                case 'MOU_003': // Hover Over Element
                    await stepExecutor(page, CommonUtils.getLocatorsByName(locators!, params.locator), this.actionUtils.hover.bind(this.actionUtils));
                    break;
                case 'MOU_004': // Click If Exists
                    try {
                        await stepExecutor(page, CommonUtils.getLocatorsByName(locators!, params.locator), this.actionUtils.click.bind(this.actionUtils));
                        break;
                    } catch (error: any) {
                        // Handle the case where the element does not exist
                        break;
                    }
                case 'MOU_005': // Click and wait for api response
                    const response = await stepExecutor(page, CommonUtils.getLocatorsByName(locators!, params.locator), this.actionUtils.clickAndWaitForApiResponse.bind(this.actionUtils), params.api);
                    this.checkAndSetOutputVariable(isOutputParameter, params.variableName, JSON.stringify(response), executionContext.actionId, executionContext.actionName);
                    localVariables![params.variableName] = JSON.stringify(response);
                    break;
                case 'MOU_006': // Scroll to xy coordinates
                    await this.actionUtils.scrollToCoordinates(page, parseInt(params.x), parseInt(params.y));
                    break;
                case 'KEY_001': // Press Key
                    await stepExecutor(page, CommonUtils.getLocatorsByName(locators!, params.locator), this.actionUtils.pressKey.bind(this.actionUtils), params.key);
                    break;
                case 'FOR_001': // Fill a text input with the given value.
                    await stepExecutor(page, CommonUtils.getLocatorsByName(locators!, params.locator), this.actionUtils.fill.bind(this.actionUtils), params.value);
                    break;
                case 'FOR_002': // Select option(s) in a dropdown.
                    await stepExecutor(page, CommonUtils.getLocatorsByName(locators!, params.locator), this.actionUtils.selectOption.bind(this.actionUtils), params.value);
                    break;
                case 'FOR_003': // Check a checkbox or radio button.
                    await stepExecutor(page, CommonUtils.getLocatorsByName(locators!, params.locator), this.actionUtils.check.bind(this.actionUtils));
                    break;
                case 'FOR_004': // Uncheck a checkbox.
                    await stepExecutor(page, CommonUtils.getLocatorsByName(locators!, params.locator), this.actionUtils.uncheck.bind(this.actionUtils));
                    break;
                case 'FOR_005':
                    // Get Text from Element
                    const extractedText = await stepExecutor(page, CommonUtils.getLocatorsByName(locators!, params.locator), this.actionUtils.getText.bind(this.actionUtils));
                    this.checkAndSetOutputVariable(isOutputParameter, params.variableName, extractedText, executionContext.actionId, executionContext.actionName);
                    localVariables![params.variableName] = extractedText;
                    break;
                case 'FOR_006': // Upload File
                    const fileId = await this.fileStorageService.getFileIdByFileName(params.fileName);
                    if (!fileId) {
                        throw new Error(`Upload File failed: no file named "${params.fileName}" was found. Make sure it was uploaded from within this action.`);
                    }
                    const fileData = await this.fileStorageService.downloadFile(fileId);
                    const tempFileName = `upload_${Date.now()}_${params.fileName}`;
                    try {
                        await stepExecutor(page, CommonUtils.getLocatorsByName(locators!, params.locator), this.actionUtils.uploadFile.bind(this.actionUtils), tempFileName, fileData, params.timeout);
                    } catch (error: any) {
                        throw error;
                    }
                    break;
                case 'FOR_007': // Select option from combobox
                    await stepExecutor(page, CommonUtils.getLocatorsByName(locators!, params.locator), this.actionUtils.selectComboboxOption.bind(this.actionUtils), params.option);
                    break;
                case 'ASSERT_001': // Check if the chosen element is visible on the page.  
                    await stepExecutor(page, CommonUtils.getLocatorsByName(locators!, params.locator), this.assertionUtils.assertVisible.bind(this.assertionUtils));
                    break;
                case 'ASSERT_002': // Assert if the chosen element contains specific text.
                    await stepExecutor(page, CommonUtils.getLocatorsByName(locators!, params.locator), this.assertionUtils.assertText.bind(this.assertionUtils), params.text);
                    break;
                case 'ASSERT_003': // Assert the current page URL.
                    await this.assertionUtils.assertURL(page, params.url);
                    break;
                case 'ASSERT_004': // Assert the page title.
                    await this.assertionUtils.assertTitle(page, params.title);
                    break;
                case 'ASSERT_005': // Assert the element is invisible.
                    await stepExecutor(page, CommonUtils.getLocatorsByName(locators!, params.locator), this.assertionUtils.assertInvisible.bind(this.assertionUtils));
                    break;
                case 'WAIT_001': // Wait for Element to Appear
                    await stepExecutor(page, CommonUtils.getLocatorsByName(locators!, params.locator), this.waitUtils.waitForElement.bind(this.waitUtils), params.timeout);
                    break;
                case 'WAIT_002': // Wait for a specific duration
                    await this.waitUtils.waitForDuration(page, parseInt(params.duration));
                    break;
                case 'WAIT_003': // Wait for API Response
                    await this.waitUtils.waitForApiResponse(page, params.api);
                    break;
                case 'WAIT_004': // Wait for Page Load
                    await this.waitUtils.waitForPageLoad(page, params.timeout);
                    break;
                case 'WAIT_005': // Wait for Network Idle
                    await this.waitUtils.waitForNetworkIdle(page, params.timeout);
                    break;
                case 'WAIT_006': // Wait for Element api response and return response
                    const waitApiResponse = await this.waitUtils.waitForApiResponse(page, params.api);
                    this.checkAndSetOutputVariable(isOutputParameter, params.variableName, JSON.stringify(waitApiResponse), executionContext.actionId, executionContext.actionName);
                    localVariables![params.variableName] = JSON.stringify(waitApiResponse);
                    break;

                case 'API_001': // API Call and Store Response
                    const apiData = await this.testApiService.getApiByApiNameAndContext(params.apiName, actionContext || "");
                    const apiResponse = await APIUtils.getApiResponse(apiData, executionContext);
                    // console.log(`[API_001] Storing response for variable "${params.variableName}":`, JSON.stringify(apiResponse, null, 2));
                    this.checkAndSetOutputVariable(isOutputParameter, params.variableName, JSON.stringify(apiResponse), executionContext.actionId, executionContext.actionName);
                    localVariables![params.variableName] = JSON.stringify(apiResponse);
                    break;

                case 'SCR_001': // Take Page Screenshot
                    await this.screenshotUtils.takeScreenshot(page, this.testCase.executionId, step.stepOrder);
                    break;
                case 'JSF_001': // Execute Custom JavaScript
                    params.string = await APIUtils.parseApiResponse(params.string, executionContext);
                    const jsResult = JSON.stringify(JSFunctionUtils.splitStringByDelimiter(params.string, params.delimiter));
                    this.checkAndSetOutputVariable(isOutputParameter, params.variableName, jsResult, executionContext.actionId, executionContext.actionName);
                    localVariables![params.variableName] = jsResult;
                    break;
                case 'JSF_002': // Execute JFS to get date
                    const dateResult = JSFunctionUtils.getDateAfterAddingDays(params.format, parseInt(params.days));
                    this.checkAndSetOutputVariable(isOutputParameter, params.variableName, dateResult, executionContext.actionId, executionContext.actionName);
                    localVariables![params.variableName] = dateResult;
                    break;
                case 'JSF_003': // Execute JSF to add numbers
                    params.valueToAdd = await APIUtils.parseApiResponse(params.valueToAdd, executionContext);
                    const sumResult = JSFunctionUtils.addNumbers(params.value, params.valueToAdd);
                    this.checkAndSetOutputVariable(isOutputParameter, params.variableName, sumResult.toString(), executionContext.actionId, executionContext.actionName);
                    localVariables![params.variableName] = sumResult.toString();
                    break;
                case 'JSF_004': // Concat strings and store in variable
                    // ✅ Resolve {{$...}} placeholders before passing to concatStrings
                    params.stringToConcat = await APIUtils.parseApiResponse(params.stringToConcat, executionContext);
                    console.log(`[JSF_004] stringToConcat after resolve: "${params.stringToConcat}"`);
                    const concatResult = JSFunctionUtils.concatStrings(params.stringToConcat, executionContext);
                    this.checkAndSetOutputVariable(isOutputParameter, params.variableName, concatResult, executionContext.actionId, executionContext.actionName);
                    localVariables![params.variableName] = concatResult;
                    break;
                case 'JSF_005': // Execute JSF to get time after adding hours, minutes and seconds
                    const timeResult = JSFunctionUtils.getTimeAfterAddingHours(params.format, parseInt(params.hours || '0'), parseInt(params.minutes || '0'), parseInt(params.seconds || '0'));
                    this.checkAndSetOutputVariable(isOutputParameter, params.variableName, timeResult, executionContext.actionId, executionContext.actionName);
                    localVariables![params.variableName] = timeResult;
                    break;
                case 'JSF_006': // Generate UUID and store in variable
                    const uuid = JSFunctionUtils.generateUUID();
                    this.checkAndSetOutputVariable(isOutputParameter, params.variableName, uuid, executionContext.actionId, executionContext.actionName);
                    localVariables![params.variableName] = uuid;
                    break;
                case 'JSF_007': // Execute JSF to get date and time after adding days/hours/minutes/seconds
                    const dateTimeResult = JSFunctionUtils.getDateTimeAfterAdding(params.format, parseInt(params.days || '0'), parseInt(params.hours || '0'), parseInt(params.minutes || '0'), parseInt(params.seconds || '0'));
                    this.checkAndSetOutputVariable(isOutputParameter, params.variableName, dateTimeResult, executionContext.actionId, executionContext.actionName);
                    localVariables![params.variableName] = dateTimeResult;
                    break;
                case 'JSF_008': { // Extract Array Field and Join
                    let extracted: any = params.string;
                    try {
                        if (typeof extracted === "string") extracted = JSON.parse(extracted);
                        if (typeof extracted === "string") extracted = JSON.parse(extracted);
                    } catch {
                        extracted = null;
                    }

                    if (params.path) {
                        // Explicit path takes priority — same "->segment" syntax (including numeric
                        // array indices) already used by parseApiResponse elsewhere in this file.
                        for (const part of params.path.split("->").map((p: string) => p.trim())) {
                            if (extracted === undefined || extracted === null) break;
                            const index = Number(part);
                            extracted = (!isNaN(index) && Array.isArray(extracted)) ? extracted[index] : extracted?.[part];
                        }
                    } else if (extracted && !Array.isArray(extracted) && typeof extracted === "object") {
                        // No path given — fall back to the one shape every API_001-stored response
                        // actually has (Salesforce-style {data:{records:[...]}}, or plainer variants).
                        if (Array.isArray(extracted.data?.records)) extracted = extracted.data.records;
                        else if (Array.isArray(extracted.data)) extracted = extracted.data;
                        else if (Array.isArray(extracted.records)) extracted = extracted.records;
                    }

                    const extractedValues = Array.isArray(extracted)
                        ? extracted.map((el: any) => (el && typeof el === 'object') ? el[params.key] : el).filter((v: any) => v !== undefined && v !== null)
                        : [];
                    const joinedResult = extractedValues.join(params.delimiter || ',');
                    // console.log(`[JSF_008] Extracted "${params.key}" from path "${params.path || '(auto-detected)'}" into "${params.variableName}":`, joinedResult);
                    this.checkAndSetOutputVariable(isOutputParameter, params.variableName, joinedResult, executionContext.actionId, executionContext.actionName);
                    localVariables![params.variableName] = joinedResult;
                    break;
                }
                case 'PAGE_001': // Click and Store New Page
                    const newPage = await stepExecutor(page, CommonUtils.getLocatorsByName(locators!, params.locator), this.actionUtils.clickAndOpenPage.bind(this.actionUtils), this.contexts);
                    this.storeNewPage(newPage, params.pageName);
                    executionContext.page = newPage;
                    console.log(`[PAGE_001] New page stored as: "${params.pageName}"`);
                    break;
                case 'PAGE_002': // Switch to Page
                    console.log(`[PAGE_002] Switching to page: "${params.pageName}"`);
                    const targetPage = await this.switchToPage(params.pageName);
                    executionContext.page = targetPage;
                    console.log(`[PAGE_002] Successfully switched to: "${params.pageName}"`);
                    break;
                case 'PAGE_003': // Close Page
                    console.log(`[PAGE_003] Closing page: "${params.pageName}"`);
                    const lastPage = await this.closePage(params.pageName);
                    executionContext.page = lastPage;
                    console.log(`[PAGE_003] Page closed and switched to: "${this.currentPageName}"`);
                    break;
                case 'PAGE_004': // Get Current Page Name
                    console.log(`[PAGE_004] Getting current page name`);
                    localVariables![params.variableName] = this.currentPageName;
                    console.log(`[PAGE_004] Stored current page name "${this.currentPageName}" in variable: ${params.variableName}`);
                    break;
                case 'VP_001': // Switch to Mobile View
                    await this.viewportUtils.setViewport(page, 390, 844);
                    return { viewportChanged: { width: 390, height: 844 } };
                case 'VP_002': // Switch to Desktop View
                    await this.viewportUtils.setViewport(page, 1366, 768);
                    return { viewportChanged: { width: 1366, height: 768 } };

                default:
                    throw new PlaywrightActionNotFoundError(`Playwright action "${step.action}" not found`, step.action || step.statementType || "NOT FOUND", this.testCase.testName);
            }
        } catch (error: any) {
            // console.error(`Error executing step "${step.action}":`, error);
            // error.screenshotBase64 = await this.screenshotUtils.getScreenshotAsBase64(page, executionId, stepNumber, false);
            let screenshotBase64: string | undefined = undefined;
            if (page && !page.isClosed()) {
                try {
                    screenshotBase64 = await this.screenshotUtils.getScreenshotAsBase64(page, executionId, stepNumber, false);
                } catch (screenshotError) {
                    // Screenshot failed, likely because page is closed
                }
            }
            error.screenshotBase64 = screenshotBase64;
            if (!this.isDebugMode) {
                await this.closeBrowser();
            }
            throw error;
        }
    }


    private async initializeBrowser(config: ExecutorConfig, executionId: string): Promise<Page> {

        // Launch browser
        const browser = await chromium.launch({
            headless: (process.env.NODE_ENV === 'production' || process.env.NODE_ENV === 'prod_test') ? true : (config.headless ?? false),
            ...(process.env.NODE_ENV === 'production' && { executablePath: '/usr/bin/chromium-browser' }),
            args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-web-security'],
            timeout: config.timeout ?? 30000,
        });

        // Create context
        const shouldRecordVideo = process.env.NODE_ENV === 'prod_test' || (process.env.NODE_ENV !== 'production' && config.recordVideo);
        const context = await browser.newContext({
            viewport: config.viewport || { width: 1280, height: 720 },
            recordVideo: shouldRecordVideo ? {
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
        this.pages.set('DEFAULT', page);
        this.pageHistory.push('DEFAULT');
        this.currentPageName = 'DEFAULT';

        return page;
    }
    async closeBrowser(): Promise<void> {
        try {
            if (this.pages) {
                for (const page of this.pages.values()) {
                    if (!page.isClosed()) {
                        await page.close();
                    }
                }
            }
            if (this.contexts) {
                await this.contexts.close();
            }
            if (this.browsers) {
                await this.browsers.close();
            }
        } catch (error: any) {
            console.error('Error closing browser resources:', error);
        }
        console.log(`Browser resources closed successfully.`);
    }

    setupPageListeners(page, executionId) {

    }


    async abortExecution(): Promise<void> {
        console.log(`Aborting execution for test case: ${this.testCase.testName}`);
        await this.closeBrowser();
    }

    private getPageByName(pageName: string): Page {
        const page = this.pages.get(pageName);
        if (!page) {
            throw new Error(`Page "${pageName}" not found. Available pages: ${Array.from(this.pages.keys()).join(', ')}`);
        }
        return page;
    }

    private async switchToPage(pageName: string): Promise<Page> {
        console.log(`[switchToPage] Switching from "${this.currentPageName}" to "${pageName}"`);

        const targetPage = this.getPageByName(pageName);

        // Bring page to front
        await targetPage.bringToFront();

        // Update current page reference
        this.currentPageName = pageName;

        // Add to history if not already at the end
        if (this.pageHistory[this.pageHistory.length - 1] !== pageName) {
            this.pageHistory.push(pageName);
        }

        console.log(`[switchToPage] Now on page: "${pageName}". History: [${this.pageHistory.join(' -> ')}]`);
        return targetPage;
    }

    private storeNewPage(page: Page, pageName: string): void {
        if (this.pages.has(pageName)) {
            console.warn(`[storeNewPage] Page "${pageName}" already exists. Overwriting...`);
        }

        this.pages.set(pageName, page);
        this.currentPageName = pageName;
        this.pageHistory.push(pageName);

        console.log(`[storeNewPage] Stored new page: "${pageName}". Total pages: ${this.pages.size}`);
        console.log(`[storeNewPage] History: [${this.pageHistory.join(' -> ')}]`);
    }

    private async closePage(pageName: string): Promise<Page> {
        console.log(`[closePage] Closing page: "${pageName}"`);

        // Handle CURRENT keyword
        const targetPageName = pageName === 'CURRENT' ? this.currentPageName : pageName;

        // Prevent closing DEFAULT page
        if (targetPageName === 'DEFAULT') {
            throw new Error('Cannot close DEFAULT page');
        }

        const pageToClose = this.getPageByName(targetPageName);

        // Remove from pages map
        this.pages.delete(targetPageName);

        // Remove from history
        this.pageHistory = this.pageHistory.filter(name => name !== targetPageName);

        // Close the page
        await pageToClose.close();

        console.log(`[closePage] Closed page: "${targetPageName}"`);

        // Switch to last page in history
        if (this.pageHistory.length > 0) {
            const lastPageName = this.pageHistory[this.pageHistory.length - 1];
            await this.switchToPage(lastPageName);
            return this.getPageByName(lastPageName);
        } else {
            // Fallback to DEFAULT if history is empty
            await this.switchToPage('DEFAULT');
            return this.getPageByName('DEFAULT');
        }
    }

    private listPages(): string[] {
        return Array.from(this.pages.keys());
    }

    private checkAndSetOutputVariable(isOutputParameter: boolean, variableName: string, value: string, actionId: string, actionName: string): boolean {
        // ✅ Always store in outputVariables so variables persist across steps in debug mode
        const trimmedName = variableName.trim();
        const existingIndex = this.outputVariables.findIndex(ov => ov.variableName === trimmedName && ov.actionId === actionId);
        if (existingIndex !== -1) {
            // ✅ Mutate in place — don't replace the array reference
            this.outputVariables[existingIndex].value = value;
        } else {
            this.outputVariables.push({ variableName: trimmedName, value: value, actionId: actionId, actionName: actionName });
        }
        return isOutputParameter;
    }


}
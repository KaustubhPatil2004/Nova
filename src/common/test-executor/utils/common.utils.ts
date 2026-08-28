import { Frame, Page, Locator } from "playwright";
import { IframeInfo } from "./action.utils";
import { LocatorDocument, locatorDetails } from "src/modules/locators/schema/locators.schema";
import { StepParameter } from "src/modules/test-actions/schema/playwright-step.schema";
import { ExecutionContext } from "../interfaces/executor.interface";
import { TestActionParameter } from "src/modules/test-actions/schema/test-actions.schema";

export interface ElementFingerprint {
    text?: string;
    title?: string;
    href?: string;
    className?: string;
    position?: number;
    parentText?: string;
    id?: string;
    name?: string;
    placeholder?: string;
    type?: string;
    value?: string;
    role?: string;
    ariaLabel?: string;
    tagName?: string;
    dataTestId?: string;
}

export class CommonUtils {
    /**
     * Calculate similarity score between stored fingerprint and actual element
     */
    private static async calculateSimilarity(
        locator: Locator,
        fingerprint: ElementFingerprint
    ): Promise<number> {
        try {
            let score = 0;
            let maxScore = 0;

            if (fingerprint.text) {
                maxScore += 30;
                const actualText = await locator.textContent();
                if (actualText?.trim() === fingerprint.text.trim()) {
                    score += 30;
                } else if (actualText?.includes(fingerprint.text) || fingerprint.text.includes(actualText || '')) {
                    score += 15;
                }
            }

            if (fingerprint.title) {
                maxScore += 25;
                const actualTitle = await locator.getAttribute('title');
                if (actualTitle === fingerprint.title) {
                    score += 25;
                } else if (actualTitle?.includes(fingerprint.title) || fingerprint.title.includes(actualTitle || '')) {
                    score += 12;
                }
            }

            if (fingerprint.href) {
                maxScore += 25;
                const actualHref = await locator.getAttribute('href');
                if (actualHref === fingerprint.href) {
                    score += 25;
                } else if (actualHref?.includes(fingerprint.href) || fingerprint.href.includes(actualHref || '')) {
                    score += 12;
                }
            }

            if (fingerprint.className) {
                maxScore += 10;
                const actualClass = await locator.getAttribute('class');
                if (actualClass === fingerprint.className) {
                    score += 10;
                } else if (actualClass?.includes(fingerprint.className) || fingerprint.className.includes(actualClass || '')) {
                    score += 5;
                }
            }

            if (fingerprint.id) {
                maxScore += 20;
                const actualId = await locator.getAttribute('id');
                if (actualId === fingerprint.id) {
                    score += 20;
                }
            }

            if (fingerprint.name) {
                maxScore += 15;
                const actualName = await locator.getAttribute('name');
                if (actualName === fingerprint.name) {
                    score += 15;
                }
            }

            if (fingerprint.placeholder) {
                maxScore += 12;
                const actualPlaceholder = await locator.getAttribute('placeholder');
                if (actualPlaceholder === fingerprint.placeholder) {
                    score += 12;
                }
            }

            if (fingerprint.type) {
                maxScore += 10;
                const actualType = await locator.getAttribute('type');
                if (actualType === fingerprint.type) {
                    score += 10;
                }
            }

            if (fingerprint.ariaLabel) {
                maxScore += 15;
                const actualAriaLabel = await locator.getAttribute('aria-label');
                if (actualAriaLabel === fingerprint.ariaLabel) {
                    score += 15;
                }
            }

            if (fingerprint.tagName) {
                maxScore += 5;
                const actualTag = await locator.evaluate(el => el.tagName.toLowerCase());
                if (actualTag === fingerprint.tagName) {
                    score += 5;
                }
            }

            if (fingerprint.position !== undefined) {
                maxScore += 10;
                score += 10;
            }

            return maxScore > 0 ? (score / maxScore) * 100 : 0;
        } catch {
            return 0;
        }
    }

    /**
     * Find best matching element from multiple candidates
     */
    private static async findBestMatch(
        page: Page | Frame,
        selector: string | Locator,
        fingerprint?: ElementFingerprint
    ): Promise<Locator | null> {
        const locator = typeof selector === 'string' ? page.locator(selector) : selector;
        const count = await locator.count();

        console.log(`[findBestMatch] Found ${count} matching elements`);

        if (!fingerprint) {
            console.log(`[findBestMatch] No fingerprint - using first element`);
            if (count > 1) {
                for (let i = 0; i < count; i++) {
                    if (await locator.nth(i).isVisible())
                        return locator.nth(i);
                }
            }
            return count > 0 ? locator.first() : null;
        }

        if (count === 1) {
            return locator.first();
        }

        let bestMatch: Locator | null = null;
        let bestScore = 0;
        let bestIndex = -1;

        for (let i = 0; i < count; i++) {
            const candidate = locator.nth(i);
            let score = await this.calculateSimilarity(candidate, fingerprint);

            if (fingerprint.position !== undefined && i === fingerprint.position) {
                score += 10;
            }

            const isVisible = await candidate.isVisible();
            console.log(`[findBestMatch] Candidate ${i}: score ${score.toFixed(1)}%, visible=${isVisible}`);

            if (isVisible && score > bestScore) {
                bestScore = score;
                bestMatch = candidate;
                bestIndex = i;
            } else if (isVisible && score === bestScore && bestMatch && !(await bestMatch.isVisible())) {
                bestMatch = candidate;
                bestIndex = i;
            }
        }

        if (bestScore < 50) {
            console.log(`[findBestMatch] Best score ${bestScore.toFixed(1)}% too low - using first element`);
            return locator.first();
        }

        console.log(`[findBestMatch] Best match: element ${bestIndex} with ${bestScore.toFixed(1)}% similarity`);
        return bestMatch;
    }

    static async getFrameForSelector(page: Page, selector: string, iframeInfo?: IframeInfo, elementFingerprint?: ElementFingerprint) {
        // ----------------------------------------
        // STEP 1 — If we KNOW the iframe, target it directly
        // ----------------------------------------
        if (iframeInfo?.isFromIframe) {
            // A) Find by Name
            if (iframeInfo.iframeName) {
                const frame = page.frame({ name: iframeInfo.iframeName });
                if (frame) return frame;
            }

            // B) Find by ID
            if (iframeInfo.iframeId) {
                const frame = page.frame({ name: iframeInfo.iframeId });
                if (frame) return frame;
            }

            // C) Find by src / partial src match
            if (iframeInfo.iframeSrc) {
                const frame = page.frame({
                    url: new RegExp(iframeInfo.iframeSrc.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
                });
                if (frame) return frame;
            }
        }

        if (selector.startsWith('getBy') || selector.includes(' >> ')) {
            return page;
        }

        const maxAttempts = 3;
        const waitTimeout = 8000;
        const retryDelay = 1000;

        // ----------------------------------------
        // SALESFORCE-SPECIFIC: Wait for search results to load
        // ----------------------------------------
        const isSalesforceSearchResult = selector.includes('outputLookup') ||
            selector.includes('forceOutputLookup') ||
            selector.includes('data-refid') ||
            selector.includes('recordId');

        if (isSalesforceSearchResult) {
            console.log(`[getFrameForSelector] Detected Salesforce search result selector`);

            try {
                console.log('[getFrameForSelector] Waiting for networkidle...');
                await page.waitForLoadState('networkidle', { timeout: 10000 });
                console.log('[getFrameForSelector] Network idle');

                const searchResultsSelectors = [
                    'table tbody tr',
                    '.slds-table tbody tr',
                    '.forceSearchResultsGridLVM',
                ];

                for (const containerSelector of searchResultsSelectors) {
                    try {
                        await page.locator(containerSelector).first().waitFor({
                            state: 'visible',
                            timeout: 3000
                        });
                        console.log(`[getFrameForSelector] Search results ready`);
                        break;
                    } catch {
                        // Try next selector
                    }
                }

                await page.waitForTimeout(1000);
            } catch {
                console.log(`[getFrameForSelector] Network wait timeout - continuing`);
            }
        }

        for (let attempt = 1; attempt <= maxAttempts; attempt++) {
            console.log(`[getFrameForSelector] Attempt ${attempt}/${maxAttempts} for selector: ${selector}`);

            // ----------------------------------------
            // STEP 2 — Try main page (Shadow DOM elements)`);

            // ----------------------------------------
            // STEP 2 — Try main page (Shadow DOM elements)
            // ----------------------------------------
            try {
                const locator = page.locator(selector);
                const count = await locator.count();

                if (count > 0) {
                    console.log(`[getFrameForSelector] Found ${count} elements on main page`);

                    const bestMatch = await this.findBestMatch(page, selector, elementFingerprint);

                    if (bestMatch) {
                        await bestMatch.waitFor({ state: 'attached', timeout: waitTimeout });
                        console.log(`[getFrameForSelector] Element visible on main page`);

                        const handle = await bestMatch.elementHandle();
                        if (handle) {
                            const frame = await handle.ownerFrame();
                            if (frame) return frame;
                        }
                    }
                }
            } catch (mainPageError) {
                const errorMsg = (mainPageError as Error).message;
                if (!errorMsg.includes('strict mode')) {
                    console.log(`[getFrameForSelector] Main page failed: ${errorMsg.slice(0, 100)}`);
                }
            }

            // ----------------------------------------
            // STEP 3 — Scan frames only if not found on main page
            // ----------------------------------------
            const allFrames = page.frames();
            if (allFrames.length > 1) {
                console.log(`[getFrameForSelector] Checking ${allFrames.length} frames...`);

                for (const frame of allFrames) {
                    try {
                        const loc = frame.locator(selector);
                        const count = await loc.count();

                        if (count > 0) {
                            await loc.first().waitFor({ state: 'visible', timeout: 2000 });
                            console.log(`[getFrameForSelector] Found in frame`);
                            const handle = await loc.first().elementHandle();
                            if (handle) return frame;
                        }
                    } catch {
                        // Continue to next frame
                    }
                }
            }

            if (attempt < maxAttempts) {
                console.log(`[getFrameForSelector] Retry in ${retryDelay}ms...`);
                await page.waitForTimeout(retryDelay);
            }
        }

        console.log('[getFrameForSelector] FAILED - Element not found');
        throw new Error(`Element not found after ${maxAttempts} attempts: ${selector}`);
    }

    static getLocatorsByName(data: LocatorDocument, locatorName: string): locatorDetails {
        if (!data?.locators) return {
            locatorName: locatorName,
            locators: [],
            isFromIframe: false,
            iframeSource: '',
            iframeId: null,
            iframeSrc: null
        };

        return data.locators
            .filter(item => item.locatorName === locatorName)[0];
    }

    static getParameterValue(param: StepParameter, context: ExecutionContext): string {
        const paramValue = param.value || "";
        const isLocalParam = context.actionParameters ?
            context.actionParameters.find(p => p.name === paramValue && (p.paramType === "local" || p.paramType === "output" || p.paramType === "inputoutput"))
            : null;

        if (isLocalParam) {
            return context.localVariables![paramValue] || "";
        }

        if (!context.testCaseParameter) {
            return paramValue;
        }

        const testCaseParam = context.testCaseParameter.find(p => p.name === paramValue);
        if (testCaseParam) {
            const testCaseParamValue = testCaseParam.value;
            // A test-case parameter's own value can itself be the NAME of a global property
            // (an indirection configured on the test case) rather than the literal value — resolve
            // that one extra hop, matching the fallback resolveParameterValue() already does for
            // Fill-style actions. Falls back to the literal value when it isn't a global-property name.
            // Checked by presence (not truthiness) so an explicitly blank configured value resolves
            // to "" rather than being treated as absent and falling through to other scopes.
            const globalEntry = context.globalProperties?.find(gp => gp.globalProperty === testCaseParamValue);
            if (globalEntry) {
                return globalEntry.value ?? "";
            }
            return testCaseParamValue ?? "";
        }

        const actionParam = context.actionParameters?.find(p => p.name === paramValue);
        if (actionParam) {
            return actionParam.value ?? "";
        }

        const globalProperty = context.globalProperties?.find(p => p.globalProperty === paramValue);
        if (globalProperty) {
            return globalProperty.value ?? "";
        }

        return paramValue;
    }

    static getObjectParameterValue(param: string, context: ExecutionContext): string {
        const paramName = param.replace('{{$', '').replace('}}', '');
        let paramValue: string = "";
        if (paramName.includes("->")) {
            const variableParts = paramName.split("->");
            const objectName = variableParts[0];
            const objectBody = CommonUtils.getParameterValue({ name: objectName, value: objectName, type: "PARAMETER" }, context);
            if (objectBody) {
                let parsedResponse = JSON.parse(objectBody);
                for (let i = 1; i < variableParts.length; i++) {
                    const part = variableParts[i].trim();
                    if (parsedResponse.hasOwnProperty(part)) {
                        paramValue = parsedResponse[part];
                    }
                    parsedResponse = parsedResponse[part];
                }
            }
        }
        else {
            paramValue = CommonUtils.getParameterValue({ value: paramName, name: paramName, type: "PARAMETER" }, context);
        }
        return paramValue;
    }

    static splitAndExtractParameters(input: string): Array<{ type: 'variable' | 'text', value: string }> {
        // Split by the pattern {{$...}} but keep the delimiters
        const parts = input.split(/(\{\{\$[^}]+\}\})/);

        const result: Array<{ type: 'variable' | 'text', value: string }> = [];

        for (const part of parts) {
            if (part.startsWith('{{$') && part.endsWith('}}')) {
                // Extract parameter name without {{$ and }}
                const paramName = part.slice(3, -2);
                result.push({ type: 'variable', value: paramName });
            } else if (part.length > 0) {
                // Add non-empty text parts
                result.push({ type: 'text', value: part });
            }
        }

        return result;
    }

    static async getLocatorFromPageOrFrame(frame: Page | Frame, selector: string, fingerprint?: ElementFingerprint): Promise<Locator> {
        if (selector.startsWith('getBy')) {
            const getLocatorFn = new Function('frame', `return frame.${selector}`);
            const locator = getLocatorFn(frame);
            // await locator.first().waitFor({ state: "attached", timeout: 5000 });
            // return locator.first();
            try {
                const match = await this.findBestMatch(frame, locator, fingerprint);
                return match || locator.first();
            } catch (err) {
                // handle error or ignore it and fallback
                console.warn('findBestMatch failed:', err);
                return locator.first();
            }
        }
        const locator = frame.locator(selector);
        // await locator.first().waitFor({ state: "attached", timeout: 5000 });
        // return locator.first();
        try {
            const match = await this.findBestMatch(frame, locator, fingerprint);
            return match || locator.first();
        } catch (err) {
            // handle error or ignore it and fallback
            console.warn('findBestMatch failed:', err);
            return locator.first();
        }
    }

    static isOutputParameter(actionParameters: TestActionParameter[], variableName: string): boolean {
        return variableName ? actionParameters.some(p => p.name === variableName && (p.paramType === "output" || p.paramType === "inputoutput")) : false;
    }
}
import type { Page } from "playwright";
import { CommonUtils, ElementFingerprint } from "./common.utils";
import { IframeInfo } from "./action.utils";

export class WaitUtils {

    async waitForElement(page: Page, selector: string, type: string, iframeDetails?: IframeInfo, fingerprint?: ElementFingerprint, timeout?: number): Promise<void> {
        // FIXED: Catch '0' values passed from the executor and force a snappy 5s default
        const numericTimeout = Number(timeout);
        const waitTime = (timeout && numericTimeout > 0) ? numericTimeout : 5000;

        const frame = await CommonUtils.getFrameForSelector(page, selector, iframeDetails, fingerprint);
        const loc = await CommonUtils.getLocatorFromPageOrFrame(frame, selector, fingerprint);
        await loc.waitFor({
            state: 'visible', // Ensures it waits for the element to actually be painted on screen
            timeout: waitTime
        });
    }

    async waitForDuration(page: Page, duration?: number): Promise<void> {
        const waitTime = (duration && duration > 0) ? duration : 2000;
        await page.waitForTimeout(waitTime);
    }

    async waitForApiResponse(page: Page, apiEndPoint: string, timeout?: number): Promise<any> {
        const waitTime = (timeout && timeout > 0) ? timeout : 30000;
        
        try {
            const response = await page.waitForResponse(response => response.url().includes(apiEndPoint), { timeout: waitTime });
            const responseObject = await response.json() || await response.text();

            return {
                headers: response.headers(),
                status: response.status(),
                data: responseObject,
                success: response.ok(),
                statusText: response.statusText(),
                error: undefined 
            };
        } catch (error : any) {
            throw new Error(`API response for endpoint ${apiEndPoint} not received within the ${waitTime}ms timeout.`);
        }
    }

    async waitForPageLoad(page: Page, timeout?: number): Promise<void> {
        const waitTime = (timeout && timeout > 0) ? timeout : 30000;
        await page.waitForLoadState('load', { timeout: waitTime });
    }

    async waitForNetworkIdle(page: Page, timeout?: number): Promise<void> {
        const waitTime = (timeout && timeout > 0) ? timeout : 30000;
        await page.waitForLoadState('networkidle', { timeout: waitTime });
    }
}
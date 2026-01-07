import { Frame, Page } from "playwright";
import { IframeInfo } from "./action.utils";
import { LocatorDocument, locatorDetails } from "src/modules/locators/schema/locators.schema";
import { StepParameter } from "src/modules/test-actions/schema/playwright-step.schema";
import { ExecutionContext } from "../interfaces/executor.interface";

export class CommonUtils {
    static async getFrameForSelector(page: Page, selector: string, iframeInfo?: IframeInfo) {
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
            // Use page directly - no frame detection needed!
            return page;
        }

        // ----------------------------------------
        // STEP 2 — Try main page (Shadow DOM elements)
        // Playwright automatically pierces Shadow DOM with page.locator()
        // ----------------------------------------
        try {
            const locator = page.locator(selector);
            // Longer timeout for Shadow DOM/LWC elements (they can take 3-5s to render)
            await locator.waitFor({ state: "attached", timeout: 5000 });
            const handle = await locator.elementHandle();
            if (handle) {
                const frame = await handle.ownerFrame();
                if (frame) return frame;
            }
        } catch (mainPageError) {
            // Continue to frame checking
        }

        // ----------------------------------------
        // STEP 3 — Scan all frames as fallback
        // ----------------------------------------
        for (const frame of page.frames()) {
            try {
                const loc = frame.locator(selector);
                await loc.waitFor({ state: "attached", timeout: 3000 });
                const handle = await loc.elementHandle();
                if (handle) return frame;
            } catch { }
        }

        throw new Error(`Element not found in any frame: ${selector}`);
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
        const isLocalParam = context.actionParameters ? context.actionParameters.find(p => p.name === paramValue && p.paramType === "local") : null;
        let result = isLocalParam
            ? context.localVariables![paramValue]
            : (context.testCaseParameter
                ? context.testCaseParameter.find(p => p.name === paramValue)?.value
                || context.actionParameters?.find(p => p.name === paramValue)?.value
                || context.globalProperties?.find(p => p.globalProperty === paramValue)?.value
                || paramValue
                : paramValue);

        return result || ""; // Ensure we always return a string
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

    static async getLocatorFromPageOrFrame(frame: Page | Frame, selector: string) {
        if (selector.startsWith('getBy')) {
            const getLocatorFn = new Function('frame', `return frame.${selector}`);
            const locator = getLocatorFn(frame);
            // await locator.first().waitFor({ state: "attached", timeout: 5000 });
            return locator.first();
        }
        const locator = frame.locator(selector);
        // await locator.first().waitFor({ state: "attached", timeout: 5000 });
        return locator.first();
    }
}
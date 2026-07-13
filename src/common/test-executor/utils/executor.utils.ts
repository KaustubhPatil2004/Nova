import { locator, locatorDetails } from "src/modules/locators/schema/locators.schema";
import { LocatorError } from "../exceptions/locator.error";
import { Page } from "playwright";
import { IframeInfo } from "./action.utils";
import { ElementNotInDomError } from "./assertion.utils";

export async function stepExecutor(page:Page, locators: locatorDetails, action: Function, ...args: any[]) {
    const iframeDetails:IframeInfo = {
        isFromIframe: locators.isFromIframe,
        iframeId: locators.iframeId || undefined,
        iframeSrc: locators.iframeSrc || undefined,
        iframeName: locators.iframeName || undefined,
    };
    let allNotInDom = true;
    let lastError: Error | null = null;
    
    for (const locator of locators.locators) {
        try {
            // Pass fingerprint from parent level to action for intelligent element matching
            const returnedValue = await action(page, locator.locator, locator.type, iframeDetails, locators.fingerprint, ...args);
            return returnedValue;
        } catch (error : any) {
            lastError = error;
            
            // If it's NOT an ElementNotInDomError, element was found but action failed
            if (!(error instanceof ElementNotInDomError)) {
                allNotInDom = false;
            }
            
            console.error(`Action failed for locator: ${locator.locator}`, error);
            continue;
        }
    }
    // Special handling for assertInvisible: if ALL locators threw ElementNotInDomError, PASS
    if (allNotInDom && action.name === 'bound assertInvisible') {
        return; // Element doesn't exist anywhere = invisible = PASS
    }
    
    // If we had a real assertion failure (element visible), throw that error
    if (lastError && !(lastError instanceof ElementNotInDomError)) {
        throw lastError;
    }
    
    throw new LocatorError('All locators failed to execute the action:' + action.name, action.name, locators.locators.map(loc => loc.locator));
}

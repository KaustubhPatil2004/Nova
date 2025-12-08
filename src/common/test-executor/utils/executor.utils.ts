import { locator, locatorDetails } from "src/modules/locators/schema/locators.schema";
import { LocatorError } from "../exceptions/locator.error";
import { Page } from "playwright";
import { IframeInfo } from "./action.utils";

export async function stepExecutor(page:Page, locators: locatorDetails, action: Function, ...args: any[]) {
    const iframeDetails:IframeInfo = {
        isFromIframe: locators.isFromIframe,
        iframeId: locators.iframeId || undefined,
        iframeSrc: locators.iframeSrc || undefined,
        iframeName: locators.iframeName || undefined,
    };
    for (const locator of locators.locators) {
        try {
            const returnedValue = await action(page, locator.locator,locator.type, iframeDetails, ...args);
            return returnedValue;
        } catch (error) {
            console.error(`Action failed for locator: ${locator.locator}`, error);
            continue;
        }
    }
    throw new LocatorError('All locators failed to execute the action:'+action.name, action.name, locators.locators.map(loc => loc.locator));
}

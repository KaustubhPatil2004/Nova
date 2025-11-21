import { locator } from "src/modules/locators/schema/locators.schema";
import { LocatorError } from "../exceptions/locator.error";
import { Page } from "playwright";

export async function stepExecutor(page:Page, locators: locator[], action: Function, ...args: any[]) {
    for (const locator of locators) {
        try {
            await action(page, locator.locator, ...args);
            return;
        } catch (error) {
            console.error(`Action failed for locator: ${locator.locator}`, error);
            continue;
        }
    }
    throw new LocatorError('All locators failed to execute the action:'+action.name, action.name, locators.map(loc => loc.locator));
}

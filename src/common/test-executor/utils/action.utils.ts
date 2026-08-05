import type { BrowserContext, Page } from "playwright";
import { clickOptions } from "../interfaces/action.interface";
import { CommonUtils, ElementFingerprint } from "./common.utils";
import { WaitUtils } from "./wait.utils";

export interface IframeInfo {
    isFromIframe?: boolean;
    iframeId?: string;
    iframeSrc?: string;
    iframeName?: string;
}

export class ActionUtils {
    private async waitForStability(loc: any): Promise<void> {
        let lastBox = await loc.boundingBox();
        for (let i = 0; i < 3; i++) {
            await new Promise(r => setTimeout(r, 500));
            const currentBox = await loc.boundingBox();
            // If the element's position hasn't changed, it's stable
            if (JSON.stringify(lastBox) === JSON.stringify(currentBox)) break;
            lastBox = currentBox;
        }
    }

    // Chromium only opens the native date/time/month/week picker when the click lands
    // exactly on the tiny calendar-icon indicator it renders — a normal center click just
    // places a text cursor in the field. showPicker() is the browser's own API to force it
    // open regardless of click position; it's a no-op (and safely swallowed) for any other
    // element type, so it's safe to call unconditionally after every successful click.
    // Deliberately excludes 'color': unlike the others (in-page overlays), showPicker() on
    // an <input type="color"> opens a native OS-level dialog with no dismiss handler here.
    private async openNativePickerIfApplicable(loc: any): Promise<void> {
        try {
            await loc.evaluate((el: any) => {
                const pickableTypes = ['date', 'time', 'month', 'week', 'datetime-local'];
                if (el?.tagName === 'INPUT' && pickableTypes.includes(el.type) && typeof el.showPicker === 'function') {
                    el.showPicker();
                }
            });
        } catch { }
    }

    // 2. Updated click method
    async click(page: Page, selector: string, type: string, iframeDetails: IframeInfo, fingerprint?: ElementFingerprint, options: clickOptions = { force: false, timeout: 30000 }): Promise<void> {
        try {
            await page.waitForLoadState('domcontentloaded', { timeout: 10000 });
        } catch { }

        try {
            await page.waitForLoadState('networkidle', { timeout: 5000 });
        } catch { }

        const frame = await CommonUtils.getFrameForSelector(page, selector, iframeDetails, fingerprint);
        const loc = await CommonUtils.getLocatorFromPageOrFrame(frame, selector, fingerprint);

        // Wait for stability BEFORE attempting any interaction
        await this.waitForStability(loc);

        let isVisible = false;
        try {
            await loc.waitFor({ state: "visible", timeout: options.timeout });
            isVisible = true;
        } catch (error: any) { }

        try {
            await loc.scrollIntoViewIfNeeded({ timeout: 5000 });
            await loc.evaluate((el: any) => el.scrollIntoView({ block: 'center', behavior: 'instant' }));
            await page.waitForTimeout(200);
        } catch { }

        if (isVisible) {
            try {
                await loc.click({ force: options.force, timeout: options.timeout });
                await this.openNativePickerIfApplicable(loc);
                return;
            } catch (e) {
                console.log('[ActionUtils.click] Standard click failed, falling back to force click');
            }
        }

        // --- FALLBACK STRATEGIES ---
        const isLwcIcon = await this.isLightningIconElement(loc);
        if (isLwcIcon) {
            const clicked = await this.clickLwcParentButton(loc);
            if (clicked) return;
        }

        try {
            await loc.click({ force: true, timeout: options.timeout });
            await this.openNativePickerIfApplicable(loc);
            return;
        } catch (forceError: any) {
            // Final desperate attempt: Native JS click
            try {
                await loc.evaluate((el: HTMLElement) => el.click());
                return;
            } catch (jsError) {
                throw new Error(`Element is not visible and all fallback click strategies failed. Selector: ${selector}.`);
            }
        }
    }

    // Add this method to ActionUtils class:

    async clickAndWaitForApiResponse(
        page: Page,
        selector: string,
        type: string,
        iframeDetails: IframeInfo,
        fingerprint: ElementFingerprint,
        apiEndPoint: string,
        options: clickOptions = { force: false, timeout: 30000 }
    ): Promise<any> {
        // Wait for page to be ready
        try {
            await page.waitForLoadState('domcontentloaded', { timeout: 10000 });
        } catch {
            // Continue even if timeout
        }

        // Try to wait for network idle (dynamic content)
        try {
            await page.waitForLoadState('networkidle', { timeout: 5000 });
        } catch {
            // Network might not become idle, continue anyway
        }

        const frame = await CommonUtils.getFrameForSelector(page, selector, iframeDetails, fingerprint);
        const loc = await CommonUtils.getLocatorFromPageOrFrame(frame, selector, fingerprint);

        let isVisible = false;
        try {
            await loc.waitFor({ state: "visible", timeout: options.timeout });
            isVisible = true;
        } catch (error: any) {
            // Element not visible, will try fallback strategies
        }

        try {
            await loc.scrollIntoViewIfNeeded({ timeout: 5000 });
        } catch { }

        try {
            await loc.evaluate(el => el.scrollIntoView({ block: 'center', behavior: 'instant' }));
            await page.waitForTimeout(200);
        } catch { }

        // ✅ Use Promise.all to ensure listener is set up BEFORE click happens
        // This prevents race conditions where API returns before listener is ready

        let apiResponse: any;

        try {
            // Create the response promise FIRST
            const responsePromise = page.waitForResponse(
                resp => resp.url().includes(apiEndPoint),
                { timeout: options.timeout }
            );

            // Then perform the click using Promise.all to run them "simultaneously"
            // The key is that responsePromise is already listening before click executes
            if (isVisible) {
                const [response] = await Promise.all([
                    responsePromise,
                    loc.click({ force: options.force, timeout: options.timeout })
                ]);
                apiResponse = response;
            } else {
                // --- FALLBACK STRATEGIES for non-visible elements ---
                console.log('[clickAndWaitForApiResponse] Element not visible, trying fallback strategies');

                const isLwcIcon = await this.isLightningIconElement(loc);
                if (isLwcIcon) {
                    console.log('[clickAndWaitForApiResponse] Detected LWC icon element, attempting parent button click');
                    const [response] = await Promise.all([
                        responsePromise,
                        this.clickLwcParentButton(loc).then(clicked => {
                            if (!clicked) {
                                return loc.click({ force: true, timeout: options.timeout });
                            }
                        })
                    ]);
                    apiResponse = response;
                } else {
                    console.log('[clickAndWaitForApiResponse] Attempting force click');
                    const [response] = await Promise.all([
                        responsePromise,
                        loc.click({ force: true, timeout: options.timeout })
                    ]);
                    apiResponse = response;
                }
            }
        } catch (error: any) {
            console.error('[clickAndWaitForApiResponse] Error:', error.message);
            throw new Error(`Failed to click element "${selector}" and capture API response for "${apiEndPoint}": ${error.message}`);
        }

        // ✅ Validate that we got a response
        if (!apiResponse) {
            throw new Error(`API response for endpoint "${apiEndPoint}" was not received after clicking "${selector}"`);
        }

        // Parse the response
        try {
            const responseObject = await apiResponse.json().catch(() => apiResponse.text());

            const result = {
                headers: apiResponse.headers(),
                status: apiResponse.status(),
                data: responseObject,
                success: apiResponse.ok(),
                statusText: apiResponse.statusText(),
                error: undefined
            };

            console.log(`[clickAndWaitForApiResponse] Successfully captured API response for "${apiEndPoint}":`, result.status);
            return result;
        } catch (parseError: any) {
            throw new Error(`Failed to parse API response for "${apiEndPoint}": ${parseError.message}`);
        }
    }

    /**
     * Check if the element is a Lightning Web Component icon element
     */
    private async isLightningIconElement(locator: any): Promise<boolean> {
        try {
            const tagName = await locator.evaluate((el: Element) => el.tagName.toLowerCase());
            return [
                'lightning-primitive-icon',
                'lightning-icon',
                'lightning-button-icon',
                'lightning-button-icon-stateful'
            ].includes(tagName);
        } catch {
            return false;
        }
    }

    /**
     * Try to click the parent button of a Lightning icon element
     */
    private async clickLwcParentButton(iconLocator: any): Promise<boolean> {
        try {
            // Get the parent hierarchy and find a clickable button
            const parentButtonClicked = await iconLocator.evaluate((el: Element) => {
                let current: Element | null = el;
                const maxDepth = 5; // Don't go too far up

                for (let i = 0; i < maxDepth && current; i++) {
                    current = current.parentElement;
                    if (!current) break;

                    const tagName = current.tagName.toLowerCase();

                    // Check if parent is a button or has button role
                    if (tagName === 'button' ||
                        tagName === 'lightning-button-icon' ||
                        current.getAttribute('role') === 'button') {

                        // Check if this parent is visible
                        const rect = current.getBoundingClientRect();
                        if (rect.width > 0 && rect.height > 0) {
                            (current as HTMLElement).click();
                            return true;
                        }
                    }
                }
                return false;
            });

            return parentButtonClicked;
        } catch (error: any) {
            console.log('[clickLwcParentButton] Failed:', error.message);
            return false;
        }
    }

    async doubleClick(page: Page, selector: string, type: string, iframeDetails: IframeInfo, fingerprint?: ElementFingerprint, options: clickOptions = { force: false, timeout: 30000 }): Promise<void> {
        const frame = await CommonUtils.getFrameForSelector(page, selector, iframeDetails, fingerprint);
        const loc = await CommonUtils.getLocatorFromPageOrFrame(frame, selector, fingerprint);
        await loc.waitFor({ state: "visible", timeout: options.timeout });

        await loc.scrollIntoViewIfNeeded();
        await loc.dblclick({ force: options.force });
    }

    async hover(page: Page, selector: string, type: string, iframeDetails: IframeInfo, fingerprint?: ElementFingerprint, options: clickOptions = { force: false, timeout: 30000 }): Promise<void> {
        const frame = await CommonUtils.getFrameForSelector(page, selector, iframeDetails, fingerprint);
        const loc = await CommonUtils.getLocatorFromPageOrFrame(frame, selector, fingerprint);
        await loc.waitFor({ state: "visible", timeout: options.timeout });

        await loc.scrollIntoViewIfNeeded();
        await loc.hover();
    }

    // KEYS DO NOT REQUIRE VISIBLE
    async pressKey(page: Page, selector: string, type: string, iframeDetails: IframeInfo, fingerprint: ElementFingerprint, key: string, options: clickOptions = { force: false, timeout: 30000 }): Promise<void> {
        const frame = await CommonUtils.getFrameForSelector(page, selector, iframeDetails, fingerprint);
        const loc = await CommonUtils.getLocatorFromPageOrFrame(frame, selector, fingerprint);
        await loc.press(key);
    }

    // FILL requires visible in most UIs
    async fill(page: Page, selector: string, type: string, iframeDetails: IframeInfo, fingerprint: ElementFingerprint, value: string, options: clickOptions = { force: false, timeout: 30000 }): Promise<void> {
        const frame = await CommonUtils.getFrameForSelector(page, selector, iframeDetails, fingerprint);
        const loc = await CommonUtils.getLocatorFromPageOrFrame(frame, selector, fingerprint);
        await loc.waitFor({ state: "visible", timeout: options.timeout });
        await loc.fill(value);
    }

    async selectOption(page: Page, selector: string, type: string, iframeDetails: IframeInfo, fingerprint: ElementFingerprint, value: string | string[], options: clickOptions = { force: false, timeout: 30000 }): Promise<void> {
        const frame = await CommonUtils.getFrameForSelector(page, selector, iframeDetails, fingerprint);
        const loc = await CommonUtils.getLocatorFromPageOrFrame(frame, selector, fingerprint);
        await loc.selectOption(value);
    }

    async check(page: Page, selector: string, type: string, iframeDetails: IframeInfo, fingerprint?: ElementFingerprint, options: clickOptions = { force: false, timeout: 30000 }): Promise<void> {
        const frame = await CommonUtils.getFrameForSelector(page, selector, iframeDetails, fingerprint);
        const loc = await CommonUtils.getLocatorFromPageOrFrame(frame, selector, fingerprint);
        await loc.check();
    }

    async uncheck(page: Page, selector: string, type: string, iframeDetails: IframeInfo, fingerprint?: ElementFingerprint, options: clickOptions = { force: false, timeout: 30000 }): Promise<void> {
        const frame = await CommonUtils.getFrameForSelector(page, selector, iframeDetails, fingerprint);
        const loc = await CommonUtils.getLocatorFromPageOrFrame(frame, selector, fingerprint);
        await loc.uncheck();
    }

    async getText(page: Page, selector: string, type: string, iframeDetails: IframeInfo, fingerprint?: ElementFingerprint, options: clickOptions = { force: false, timeout: 30000 }): Promise<string> {
        if (type === "pw-chain") {
            const text = await eval(`page.${selector}`).innerText();
            console.log("Extracted text using pw-chain:", text);
            return text;
        } else {
            const frame = await CommonUtils.getFrameForSelector(page, selector, iframeDetails, fingerprint);
            const locator = await CommonUtils.getLocatorFromPageOrFrame(frame, selector, fingerprint);

            await locator.waitFor({ state: "attached", timeout: options.timeout });
            await locator.waitFor({ state: "visible", timeout: options.timeout });

            // Get the element's tag name to determine extraction method
            const tagName = await locator.evaluate((el) => el.tagName.toLowerCase());

            let text: string = '';

            try {
                switch (tagName) {
                    case 'input':
                        // For input elements, check the type
                        const inputType = await locator.getAttribute('type') || 'text';
                        if (['text', 'email', 'password', 'number', 'tel', 'url', 'search'].includes(inputType)) {
                            text = await locator.inputValue();
                        } else if (inputType === 'checkbox' || inputType === 'radio') {
                            const isChecked = await locator.isChecked();
                            text = isChecked ? 'checked' : 'unchecked';
                        } else {
                            // For other input types, try to get value attribute
                            text = (await locator.getAttribute('value')) || '';
                        }
                        break;

                    case 'textarea':
                        text = await locator.inputValue();
                        break;

                    case 'select':
                        // For select elements, get the selected option's text
                        text = await locator.evaluate((select: HTMLSelectElement) => {
                            const selectedOption = select.options[select.selectedIndex];
                            return selectedOption ? selectedOption.text : '';
                        });
                        break;

                    case 'img':
                        // For images, return alt text or src
                        text = (await locator.getAttribute('alt')) || (await locator.getAttribute('src')) || '';
                        break;

                    default:
                        // For all other elements (div, span, p, etc.), use innerText
                        // Try innerText first, fallback to textContent if empty
                        text = await locator.innerText();
                        if (!text.trim()) {
                            text = await locator.textContent() || '';
                        }
                        break;
                }
            } catch (error: any) {
                console.warn(`Primary text extraction failed for ${tagName}, trying fallback methods:`, error.message);

                // Fallback methods in order of preference
                try {
                    text = await locator.inputValue();
                } catch {
                    try {
                        text = await locator.innerText();
                    } catch {
                        try {
                            text = await locator.textContent() || '';
                        } catch {
                            try {
                                text = (await locator.getAttribute('value')) || '';
                            } catch {
                                console.error(`All text extraction methods failed for selector: ${selector}`);
                                text = '';
                            }
                        }
                    }
                }
            }

            console.log(`Extracted text from ${tagName}:`, text);
            return text.trim();
        }
    }

    async isSelected(page: Page, selector: string, type: string, iframeDetails: IframeInfo, fingerprint?: ElementFingerprint, options: clickOptions = { force: false, timeout: 30000 }): Promise<boolean> {
        const frame = await CommonUtils.getFrameForSelector(page, selector, iframeDetails, fingerprint);
        const loc = await CommonUtils.getLocatorFromPageOrFrame(frame, selector, fingerprint);
        await loc.waitFor({ state: "attached", timeout: options.timeout });
        return await loc.isChecked();
    }

    async getAttributes(page: Page, selector: string, type: string, iframeDetails: IframeInfo, fingerprint?: ElementFingerprint, options: clickOptions = { force: false, timeout: 30000 }): Promise<{ [key: string]: string | null }> {
        const frame = await CommonUtils.getFrameForSelector(page, selector, iframeDetails, fingerprint);
        const loc = await CommonUtils.getLocatorFromPageOrFrame(frame, selector, fingerprint);
        await loc.waitFor({ state: "attached", timeout: options.timeout });
        const attributes = await loc.evaluate((element) => {
            const attrs: { [key: string]: string | null } = {};
            for (let attr of element.attributes) {
                attrs[attr.name] = attr.value;
            }
            return attrs;
        });
        return attributes;
    }

    async uploadFile(page: Page, selector: string, type: string, iframeDetails: IframeInfo, fingerprint: ElementFingerprint, fileName: string, fileData: { buffer: Buffer; metadata: any }, timeout: number = 5000): Promise<void> {
        const fs = require('fs').promises;
        const path = require('path');
        const os = require('os');

        // Create temporary file
        const tempDir = os.tmpdir();
        const contentType = fileData.metadata.contentType || 'application/octet-stream';
        const fileExtension = this.getExtensionFromContentType(contentType);

        // Remove extension from fileName if it exists, then add the correct one
        const baseName = path.basename(fileName, path.extname(fileName));

        // Create temp filename with proper extension from content type
        const tempFileName = `upload_${Date.now()}_${Math.random().toString(36).substring(7)}_${baseName}${fileExtension}`;
        const tempFilePath = path.join(tempDir, tempFileName);


        try {
            // Write buffer to temporary file
            await fs.writeFile(tempFilePath, fileData.buffer);
            console.log(`Created temp file: ${tempFilePath}`);

            const frame = await CommonUtils.getFrameForSelector(page, selector, iframeDetails, fingerprint);
            const targetElement = await CommonUtils.getLocatorFromPageOrFrame(frame, selector, fingerprint);

            // File inputs are commonly hidden by design (e.g. Salesforce's slds-assistive-text) —
            // only require "attached", not "visible", before checking the element type.
            await targetElement.waitFor({ state: "attached", timeout: 3000 });

            const elementTag = await targetElement.evaluate(el => el.tagName.toLowerCase());
            const elementType = await targetElement.getAttribute('type');

            console.log(`Upload target: tag=${elementTag}, type=${elementType}, selector=${selector}`);

            if (elementTag === 'input' && elementType === 'file') {
                console.log('Direct file input detected, uploading directly');
                const debugInfo = await targetElement.evaluate((el: any) => ({
                    id: el.id, name: el.name, ariaDescribedby: el.getAttribute('aria-describedby'),
                    ariaLabelledby: el.getAttribute('aria-labelledby'),
                    nearestLabelText: el.closest('div')?.querySelector('label')?.textContent?.trim()
                }));
                console.log('[UPLOAD TARGET IDENTITY]', debugInfo);
                await targetElement.setInputFiles(tempFilePath);
            } else {
                // Strategy 2: Button/CTA — this path clicks the element, so it does need to be visible
                await targetElement.waitFor({ state: "visible", timeout: 3000 });
                console.log('Button/CTA detected, searching for hidden file input');

                // Try to find and upload to hidden file input directly first
                const hiddenFileInput = await this.findHiddenFileInput(frame, targetElement);
                if (hiddenFileInput) {
                    console.log('Found hidden file input, attempting direct upload');
                    try {
                        await hiddenFileInput.setInputFiles(tempFilePath);
                        console.log('File uploaded directly to hidden input');
                        return;
                    } catch (error: any) {
                        console.log('Direct hidden input upload failed, trying click approach');
                    }
                }

                // Try click strategies with file chooser
                const clickStrategies = [
                    // Strategy A: Normal click
                    async () => {
                        const fileChooserPromise = page.waitForEvent('filechooser', { timeout: 5000 });
                        await targetElement.click();
                        const fileChooser = await fileChooserPromise;
                        await fileChooser.setFiles(tempFilePath);
                    },

                    // Strategy B: Force click
                    async () => {
                        const fileChooserPromise = page.waitForEvent('filechooser', { timeout: 5000 });
                        await targetElement.click({ force: true });
                        const fileChooser = await fileChooserPromise;
                        await fileChooser.setFiles(tempFilePath);
                    },

                    // Strategy C: Double click
                    async () => {
                        const fileChooserPromise = page.waitForEvent('filechooser', { timeout: 5000 });
                        await targetElement.dblclick();
                        const fileChooser = await fileChooserPromise;
                        await fileChooser.setFiles(tempFilePath);
                    },

                    // Strategy D: Hover then click
                    async () => {
                        const fileChooserPromise = page.waitForEvent('filechooser', { timeout: 5000 });
                        await targetElement.hover();
                        await page.waitForTimeout(100);
                        await targetElement.click();
                        const fileChooser = await fileChooserPromise;
                        await fileChooser.setFiles(tempFilePath);
                    },

                    // Strategy E: Keyboard activation
                    async () => {
                        const fileChooserPromise = page.waitForEvent('filechooser', { timeout: 5000 });
                        await targetElement.focus();
                        await targetElement.press('Space');
                        const fileChooser = await fileChooserPromise;
                        await fileChooser.setFiles(tempFilePath);
                    },

                    // Strategy F: Dispatch event
                    async () => {
                        const fileChooserPromise = page.waitForEvent('filechooser', { timeout: 5000 });
                        await targetElement.dispatchEvent('click');
                        const fileChooser = await fileChooserPromise;
                        await fileChooser.setFiles(tempFilePath);
                    },
                ];

                let uploadSuccess = false;
                for (let i = 0; i < clickStrategies.length; i++) {
                    try {
                        console.log(`Trying click strategy ${i + 1}/${clickStrategies.length}`);
                        await clickStrategies[i]();
                        console.log(`File uploaded via file chooser using strategy ${i + 1}`);
                        uploadSuccess = true;
                        break;
                    } catch (error: any) {
                        console.log(`Strategy ${i + 1} failed:`, error.message);
                    }
                }

                // Final fallback: aggressive hidden input search
                if (!uploadSuccess) {
                    const finalFileInput = await this.findHiddenFileInputAggressive(frame);
                    if (finalFileInput) {
                        console.log('Using aggressive hidden input search as final fallback');
                        await finalFileInput.setInputFiles(tempFilePath);
                        console.log('File uploaded via aggressive fallback');
                    } else {
                        throw new Error(`Failed to upload file: All strategies failed for selector ${selector}`);
                    }
                }
            }

            console.log('File upload completed successfully');

        } catch (error: any) {
            console.error('File upload failed:', error);
            throw error;
        } finally {
            // Clean up temporary file
            await new WaitUtils().waitForDuration(page, timeout); // Small delay to ensure file operations are complete
            try {
                await fs.unlink(tempFilePath);
                console.log(`Cleaned up temp file: ${tempFilePath}`);
            } catch (cleanupError) {
                console.warn(`Failed to cleanup temp file ${tempFilePath}:`, (cleanupError as any).message);
            }
        }
    }


    // Add this helper method to the ActionUtils class
    private getExtensionFromContentType(contentType: string): string {
        const mimeToExtension: { [key: string]: string } = {
            // Images
            'image/jpeg': '.jpg',
            'image/jpg': '.jpg',
            'image/png': '.png',
            'image/gif': '.gif',
            'image/bmp': '.bmp',
            'image/webp': '.webp',
            'image/svg+xml': '.svg',
            'image/tiff': '.tiff',

            // Documents
            'application/pdf': '.pdf',
            'application/msword': '.doc',
            'application/vnd.openxmlformats-officedocument.wordprocessingml.document': '.docx',
            'application/vnd.ms-excel': '.xls',
            'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': '.xlsx',
            'application/vnd.ms-powerpoint': '.ppt',
            'application/vnd.openxmlformats-officedocument.presentationml.presentation': '.pptx',
            'text/plain': '.txt',
            'text/csv': '.csv',
            'application/rtf': '.rtf',

            // Archives
            'application/zip': '.zip',
            'application/x-rar-compressed': '.rar',
            'application/x-7z-compressed': '.7z',
            'application/x-tar': '.tar',
            'application/gzip': '.gz',

            // Web
            'text/html': '.html',
            'text/css': '.css',
            'application/javascript': '.js',
            'application/json': '.json',
            'application/xml': '.xml',

            // Media
            'video/mp4': '.mp4',
            'video/avi': '.avi',
            'video/quicktime': '.mov',
            'audio/mpeg': '.mp3',
            'audio/wav': '.wav',
            'audio/ogg': '.ogg',

            // Default
            'application/octet-stream': '.bin'
        };

        // Get extension from mime type
        const extension = mimeToExtension[contentType.toLowerCase()];

        if (extension) {
            return extension;
        }

        // Fallback: try to extract from content type (e.g., "image/jpeg" -> ".jpeg")
        const parts = contentType.split('/');
        if (parts.length === 2) {
            return `.${parts[1]}`;
        }

        // Final fallback
        return '.tmp';
    }
    private async findHiddenFileInput(frame: any, clickedElement: any): Promise<any> {
        // Strategy 1: Look for file input in the same parent container
        const parentContainer = clickedElement.locator('xpath=ancestor::div[1] | ancestor::form[1] | ancestor::section[1]');
        let fileInput = parentContainer.locator('input[type="file"]').first();

        if (await fileInput.count() > 0) {
            console.log('Found file input in parent container');
            return fileInput;
        }

        // Strategy 2: Check if clicked element has data attributes pointing to file input
        const targetInputId = await clickedElement.getAttribute('data-target') ||
            await clickedElement.getAttribute('for') ||
            await clickedElement.getAttribute('aria-controls');

        if (targetInputId) {
            fileInput = frame.locator(`#${targetInputId}`);
            if (await fileInput.count() > 0 && await fileInput.getAttribute('type') === 'file') {
                console.log(`Found target file input by ID: ${targetInputId}`);
                return fileInput;
            }
        }

        return null;
    }
    private async findHiddenFileInputAggressive(frame: any): Promise<any> {
        // Search strategies in order of preference
        const searchStrategies = [
            // Strategy 1: All file inputs on the page
            () => frame.locator('input[type="file"]').first(),

            // Strategy 2: Hidden file inputs
            () => frame.locator('input[type="file"][style*="display: none"], input[type="file"][style*="visibility: hidden"], input[type="file"].hidden').first(),

            // Strategy 3: File inputs with common hiding classes
            () => frame.locator('input[type="file"].d-none, input[type="file"].sr-only, input[type="file"].visually-hidden').first(),

            // Strategy 4: File inputs inside common upload containers
            () => frame.locator('.file-upload input[type="file"], .upload-area input[type="file"], .dropzone input[type="file"]').first(),

            // Strategy 5: Any input with accept attribute (likely file input)
            () => frame.locator('input[accept]').first(),
        ];

        for (let i = 0; i < searchStrategies.length; i++) {
            const fileInput = searchStrategies[i]();
            if (await fileInput.count() > 0) {
                console.log(`Found file input using aggressive strategy ${i + 1}`);
                return fileInput;
            }
        }

        return null;
    }

    async selectComboboxOption(
        page: Page,
        selector: string,
        type: string,
        iframeDetails: IframeInfo,
        fingerprint: ElementFingerprint | undefined,
        option: string,
        options: clickOptions = { force: false, timeout: 30000 }
    ): Promise<void> {
        console.log(`[selectComboboxOption] Starting selection of option: "${option}" from combobox`);

        try {
            await page.waitForLoadState('domcontentloaded', { timeout: 10000 });
        } catch {
            // Continue even if timeout
        }

        const frame = await CommonUtils.getFrameForSelector(page, selector, iframeDetails, fingerprint);
        const comboboxButton = await CommonUtils.getLocatorFromPageOrFrame(frame, selector, fingerprint);

        try {
            // Wait for combobox button to be ready
            await comboboxButton.waitFor({ state: "attached", timeout: options.timeout });
            console.log(`[selectComboboxOption] Combobox button found and attached`);

            // Strategy 1: Check if this is a standard HTML <select> element
            const tagName = await comboboxButton.evaluate((el) => el.tagName.toLowerCase()).catch(() => null);
            if (tagName === 'select') {
                console.log(`[selectComboboxOption] Detected standard HTML select, using selectOption()`);
                await comboboxButton.selectOption({ label: option });
                console.log(`[selectComboboxOption] Successfully selected option using selectOption()`);
                return;
            }

            // Strategy 2+: Custom comboboxes (Lightning, ARIA, etc.)
            console.log(`[selectComboboxOption] Detected custom combobox (tag: ${tagName}), proceeding with multi-strategy approach`);

            // Step 1: Check if dropdown is already open
            let isExpanded = false;
            try {
                const ariaExpanded = await comboboxButton.getAttribute('aria-expanded');
                isExpanded = ariaExpanded === 'true';
                console.log(`[selectComboboxOption] Dropdown initial state: ${isExpanded ? 'OPEN' : 'CLOSED'} (aria-expanded="${ariaExpanded}")`);
            } catch (error: any) {
                console.log(`[selectComboboxOption] Could not determine aria-expanded state:`, error.message);
            }

            // Step 2: Open dropdown if not already open
            if (!isExpanded) {
                console.log(`[selectComboboxOption] Opening dropdown by clicking combobox button`);
                try {
                    await comboboxButton.scrollIntoViewIfNeeded({ timeout: 5000 });
                } catch { }

                await comboboxButton.click({ force: options.force, timeout: options.timeout });

                // Wait for dropdown to open
                try {
                    await comboboxButton.waitFor({ state: "visible", timeout: 2000 });
                    await page.waitForTimeout(300); // Small delay for animation
                } catch { }

                // Verify dropdown opened
                const ariaExpandedAfterClick = await comboboxButton.getAttribute('aria-expanded');
                console.log(`[selectComboboxOption] After click, aria-expanded="${ariaExpandedAfterClick}"`);
            }

            // Step 3: Find and click the option using multiple strategies
            const strategies = [
                // Strategy 2A: Salesforce Lightning Web Component - By data-value in listbox
                async () => {
                    console.log(`[Strategy 2A] Trying Salesforce Lightning by data-value in listbox`);
                    const listbox = frame.locator('div[role="listbox"]').first();
                    await listbox.waitFor({ state: "attached", timeout: 3000 });

                    const optionLocator = listbox.locator(`lightning-base-combobox-item[role="option"][data-value="${option}"]`);
                    await optionLocator.waitFor({ state: "attached", timeout: 3000 });
                    await optionLocator.click({ force: options.force, timeout: options.timeout });
                    console.log(`[Strategy 2A] SUCCESS: Clicked option by data-value="${option}"`);
                },

                // Strategy 2B: Salesforce Lightning - By title attribute inside listbox
                async () => {
                    console.log(`[Strategy 2B] Trying Salesforce Lightning by title attribute`);
                    const listbox = frame.locator('div[role="listbox"]').first();
                    await listbox.waitFor({ state: "attached", timeout: 3000 });

                    // Find the span with matching title, then get parent lightning-base-combobox-item
                    const optionSpan = listbox.locator(`span[title="${option}"]`).first();
                    await optionSpan.waitFor({ state: "attached", timeout: 3000 });

                    const parentOption = optionSpan.locator('xpath=ancestor::lightning-base-combobox-item[@role="option"]').first();
                    await parentOption.click({ force: options.force, timeout: options.timeout });
                    console.log(`[Strategy 2B] SUCCESS: Clicked parent option of span[title="${option}"]`);
                },

                // Strategy 2C: Salesforce Lightning - By text content in listbox
                async () => {
                    console.log(`[Strategy 2C] Trying Salesforce Lightning by text content`);
                    const listbox = frame.locator('div[role="listbox"]').first();
                    await listbox.waitFor({ state: "attached", timeout: 3000 });

                    const optionLocator = listbox.locator(`lightning-base-combobox-item[role="option"]:has-text("${option}")`).first();
                    await optionLocator.waitFor({ state: "attached", timeout: 3000 });
                    await optionLocator.click({ force: options.force, timeout: options.timeout });
                    console.log(`[Strategy 2C] SUCCESS: Clicked option by text content="${option}"`);
                },

                // Strategy 3A: Generic ARIA combobox - By role="option" with exact text
                async () => {
                    console.log(`[Strategy 3A] Trying generic ARIA by role="option" with exact text`);
                    const optionLocator = frame.locator(`[role="option"]:has-text("${option}")`).first();
                    await optionLocator.waitFor({ state: "visible", timeout: 3000 });
                    await optionLocator.click({ force: options.force, timeout: options.timeout });
                    console.log(`[Strategy 3A] SUCCESS: Clicked option by role="option" with text="${option}"`);
                },

                // Strategy 3B: Generic ARIA combobox - By role="option" and data-value
                async () => {
                    console.log(`[Strategy 3B] Trying generic ARIA by role="option" and data-value`);
                    const optionLocator = frame.locator(`[role="option"][data-value="${option}"]`).first();
                    await optionLocator.waitFor({ state: "visible", timeout: 3000 });
                    await optionLocator.click({ force: options.force, timeout: options.timeout });
                    console.log(`[Strategy 3B] SUCCESS: Clicked option by data-value="${option}"`);
                },

                // Strategy 4A: Common dropdown patterns - li elements
                async () => {
                    console.log(`[Strategy 4A] Trying common dropdown pattern - li elements`);
                    const optionLocator = frame.locator(`ul li:has-text("${option}")`).first();
                    await optionLocator.waitFor({ state: "visible", timeout: 3000 });
                    await optionLocator.click({ force: options.force, timeout: options.timeout });
                    console.log(`[Strategy 4A] SUCCESS: Clicked li option with text="${option}"`);
                },

                // Strategy 4B: Common dropdown patterns - div with specific classes
                async () => {
                    console.log(`[Strategy 4B] Trying common dropdown pattern - div.option`);
                    const optionLocator = frame.locator(`div[class*="option"]:has-text("${option}"), div[class*="item"]:has-text("${option}")`).first();
                    await optionLocator.waitFor({ state: "visible", timeout: 3000 });
                    await optionLocator.click({ force: options.force, timeout: options.timeout });
                    console.log(`[Strategy 4B] SUCCESS: Clicked div option with text="${option}"`);
                },

                // Strategy 5: Fallback - Only select visible options within the currently opened dropdown
                async () => {
                    console.log(`[Strategy 5] Trying fallback - only visible options within opened dropdown`);
                    // Find all dropdowns that are visible
                    const visibleDropdowns = frame.locator('div[role="listbox"]:visible');
                    const dropdownCount = await visibleDropdowns.count();
                    if (dropdownCount === 0) {
                        throw new Error('No visible dropdown found for fallback strategy');
                    }
                    // For each visible dropdown, try to find the option
                    for (let d = 0; d < dropdownCount; d++) {
                        const dropdown = visibleDropdowns.nth(d);
                        // Only consider option elements inside this dropdown
                        const optionLocators = dropdown.locator('[role="option"]:has-text("' + option + '")');
                        const optionCount = await optionLocators.count();
                        console.log(`[Strategy 5] Dropdown ${d}: Found ${optionCount} options with text="${option}"`);
                        for (let i = 0; i < optionCount; i++) {
                            try {
                                const element = optionLocators.nth(i);
                                const isVisible = await element.isVisible({ timeout: 1000 });
                                const tagName = await element.evaluate(el => el.tagName.toLowerCase());
                                console.log(`[Strategy 5] Dropdown ${d} Match ${i}: tag=${tagName}, visible=${isVisible}`);
                                if (isVisible) {
                                    await element.click({ force: options.force, timeout: options.timeout });
                                    console.log(`[Strategy 5] SUCCESS: Clicked match ${i} (${tagName}) in dropdown ${d}`);
                                    return;
                                }
                            } catch (error: any) {
                                console.log(`[Strategy 5] Dropdown ${d} Match ${i} failed:`, error.message);
                                continue;
                            }
                        }
                    }
                    throw new Error('All fallback matches in visible dropdowns failed');
                },

                // Strategy 6: Keyboard navigation (last resort)
                async () => {
                    console.log(`[Strategy 6] Trying keyboard navigation as last resort`);
                    await comboboxButton.focus();
                    await page.keyboard.press('ArrowDown'); // Open dropdown
                    await page.waitForTimeout(200);

                    // Type the option text to filter/search
                    await page.keyboard.type(option, { delay: 50 });
                    await page.waitForTimeout(300);
                    await page.keyboard.press('Enter');
                    console.log(`[Strategy 6] SUCCESS: Selected option via keyboard navigation`);
                }
            ];

            // Execute strategies sequentially until one succeeds
            let lastError: Error | null = null;
            for (let i = 0; i < strategies.length; i++) {
                try {
                    await strategies[i]();
                    console.log(`[selectComboboxOption] Successfully selected option "${option}" using strategy ${i + 1}`);

                    // Strictly verify selection for LWC and skip for other custom comboboxes
                    try {
                        // Wait for the visible value in the combobox button to update
                        const valueSpan = comboboxButton.locator('span.slds-truncate');
                        if (await valueSpan.count() > 0) {
                            await valueSpan.waitFor({ state: "visible", timeout: 2000 });
                            await page.waitForTimeout(200); // Allow for UI update/animation

                            const selectedText = (await valueSpan.innerText()).trim();
                            console.log(`[selectComboboxOption] Combobox visible value after selection: "${selectedText}"`);
                            if (selectedText !== option) {
                                throw new Error(`Combobox value did not update to "${option}", found "${selectedText}"`);
                            }
                        } else {
                            console.log(`[selectComboboxOption] No span.slds-truncate found, skipping strict verification`);
                        }
                    } catch (verifyError) {
                        console.log(`[selectComboboxOption] Verification failed:`, (verifyError as any).message);
                        throw verifyError;
                    }

                    return; // Success!
                } catch (error: any) {
                    lastError = error;
                    console.log(`[selectComboboxOption] Strategy ${i + 1} failed:`, error.message);
                    // Continue to next strategy
                }
            }

            // All strategies failed
            throw new Error(
                `Failed to select option "${option}" from combobox. All ${strategies.length} strategies failed. ` +
                `Last error: ${lastError?.message || 'Unknown'}. ` +
                `Selector: ${selector}`
            );

        } catch (error: any) {
            console.error(`[selectComboboxOption] Critical error:`, error);
            throw new Error(`Failed to select combobox option "${option}": ${error.message}`);
        }
    }

    async clickAndOpenPage(page: Page, selector: string, type: string, iframeDetails: IframeInfo, fingerprint: ElementFingerprint, context: BrowserContext, options: clickOptions = { force: false, timeout: 30000 }): Promise<Page | null> {
        const frame = await CommonUtils.getFrameForSelector(page, selector, iframeDetails, fingerprint);
        const clickableElement = await CommonUtils.getLocatorFromPageOrFrame(frame, selector, fingerprint);

        // Set up promise to wait for popup BEFORE clicking
        const [newPage] = await Promise.all([
            context.waitForEvent('page', { timeout: 30000 }),
            clickableElement.click()
        ]);

        // Wait for new page to load
        await newPage.waitForLoadState('domcontentloaded', { timeout: 10000 });
        return newPage;
    }

    async scrollToCoordinates(page: Page, x: number, y: number) {
        await page.evaluate(([scrollX, scrollY]) => {
            window.scrollTo(scrollX, scrollY);
        }, [x, y]);
    }
}
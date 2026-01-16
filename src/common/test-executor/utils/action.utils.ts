import type { Page } from "playwright";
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
    async click(page: Page, selector: string, type: string, iframeDetails: IframeInfo, fingerprint?: ElementFingerprint,  options: clickOptions = { force: false, timeout: 30000 }): Promise<void> {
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
        const loc = await CommonUtils.getLocatorFromPageOrFrame(frame, selector);
        try {
            await loc.waitFor({ state: "visible", timeout: options.timeout });
        } catch (error) {
        }
        try{
            await loc.scrollIntoViewIfNeeded({ timeout: 5000 });
        }catch{}
        await loc.click({ force: options.force, timeout: options.timeout });
    }

    async doubleClick(page: Page, selector: string, type: string, iframeDetails: IframeInfo, fingerprint?: ElementFingerprint,  options: clickOptions = { force: false, timeout: 30000 }): Promise<void> {
        const frame = await CommonUtils.getFrameForSelector(page, selector, iframeDetails, fingerprint);
        const loc = await CommonUtils.getLocatorFromPageOrFrame(frame, selector);
        await loc.waitFor({ state: "visible", timeout: options.timeout });

        await loc.scrollIntoViewIfNeeded();
        await loc.dblclick({ force: options.force });
    }

    async hover(page: Page, selector: string, type: string, iframeDetails: IframeInfo, fingerprint?: ElementFingerprint,  options: clickOptions = { force: false, timeout: 30000 }): Promise<void> {
        const frame = await CommonUtils.getFrameForSelector(page, selector, iframeDetails, fingerprint);
        const loc = await CommonUtils.getLocatorFromPageOrFrame(frame, selector);
        await loc.waitFor({ state: "visible", timeout: options.timeout });

        await loc.scrollIntoViewIfNeeded();
        await loc.hover();
    }

    // KEYS DO NOT REQUIRE VISIBLE
    async pressKey(page: Page, selector: string, type: string, iframeDetails: IframeInfo, fingerprint: ElementFingerprint,  key: string, options: clickOptions = { force: false, timeout: 30000 }): Promise<void> {
        const frame = await CommonUtils.getFrameForSelector(page, selector, iframeDetails, fingerprint);
        const loc = await CommonUtils.getLocatorFromPageOrFrame(frame, selector);
        await loc.press(key);
    }

    // FILL requires visible in most UIs
    async fill(page: Page, selector: string, type: string, iframeDetails: IframeInfo, fingerprint: ElementFingerprint,  value: string, options: clickOptions = { force: false, timeout: 30000 }): Promise<void> {
        const frame = await CommonUtils.getFrameForSelector(page, selector, iframeDetails, fingerprint);
        const loc = await CommonUtils.getLocatorFromPageOrFrame(frame, selector);
        await loc.waitFor({ state: "visible", timeout: options.timeout });
        await loc.fill(value);
    }

    async selectOption(page: Page, selector: string, type: string, iframeDetails: IframeInfo, fingerprint: ElementFingerprint,  value: string | string[], options: clickOptions = { force: false, timeout: 30000 }): Promise<void> {
        const frame = await CommonUtils.getFrameForSelector(page, selector, iframeDetails, fingerprint);
        const loc = await CommonUtils.getLocatorFromPageOrFrame(frame, selector);
        await loc.selectOption(value);
    }

    async check(page: Page, selector: string, type: string, iframeDetails: IframeInfo, fingerprint?: ElementFingerprint,  options: clickOptions = { force: false, timeout: 30000 }): Promise<void> {
        const frame = await CommonUtils.getFrameForSelector(page, selector, iframeDetails, fingerprint);
        const loc = await CommonUtils.getLocatorFromPageOrFrame(frame, selector);
        await loc.check();
    }

    async uncheck(page: Page, selector: string, type: string, iframeDetails: IframeInfo, fingerprint?: ElementFingerprint,  options: clickOptions = { force: false, timeout: 30000 }): Promise<void> {
        const frame = await CommonUtils.getFrameForSelector(page, selector, iframeDetails, fingerprint);
        const loc = await CommonUtils.getLocatorFromPageOrFrame(frame, selector);
        await loc.uncheck();
    }

    async getText(page: Page, selector: string, type: string, iframeDetails: IframeInfo, fingerprint?: ElementFingerprint,  options: clickOptions = { force: false, timeout: 30000 }): Promise<string> {
        if (type === "pw-chain") {
            const text = await eval(`page.${selector}`).innerText();
            console.log("Extracted text using pw-chain:", text);
            return text;
        } else {
            const frame = await CommonUtils.getFrameForSelector(page, selector, iframeDetails, fingerprint);
            const locator = await CommonUtils.getLocatorFromPageOrFrame(frame, selector);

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
            } catch (error) {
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

    async isSelected(page: Page, selector: string, type: string, iframeDetails: IframeInfo, fingerprint?: ElementFingerprint,  options: clickOptions = { force: false, timeout: 30000 }): Promise<boolean> {
        const frame = await CommonUtils.getFrameForSelector(page, selector, iframeDetails, fingerprint);
        const loc = await CommonUtils.getLocatorFromPageOrFrame(frame, selector);
        await loc.waitFor({ state: "attached", timeout: options.timeout });
        return await loc.isChecked();
    }

    async getAttributes(page: Page, selector: string, type: string, iframeDetails: IframeInfo, fingerprint?: ElementFingerprint,  options: clickOptions = { force: false, timeout: 30000 }): Promise<{ [key: string]: string | null }> {
        const frame = await CommonUtils.getFrameForSelector(page, selector, iframeDetails, fingerprint);
        const loc = await CommonUtils.getLocatorFromPageOrFrame(frame, selector);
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

    async uploadFile(page: Page, selector: string, type: string, iframeDetails: IframeInfo, fingerprint: ElementFingerprint,  fileName: string, fileData: { buffer: Buffer; metadata: any }, timeout: number = 5000): Promise<void> {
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
            const targetElement = await CommonUtils.getLocatorFromPageOrFrame(frame, selector);

            // Wait for the target element to be visible
            await targetElement.waitFor({ state: "attached", timeout: 3000 });
            await targetElement.waitFor({ state: "visible", timeout: 3000 });

            // Check the element type and determine upload strategy
            const elementTag = await targetElement.evaluate(el => el.tagName.toLowerCase());
            const elementType = await targetElement.getAttribute('type');

            console.log(`Upload target: tag=${elementTag}, type=${elementType}, selector=${selector}`);

            if (elementTag === 'input' && elementType === 'file') {
                // Strategy 1: Direct file input - upload directly
                console.log('Direct file input detected, uploading directly');
                await targetElement.setInputFiles(tempFilePath);
            } else {
                // Strategy 2: Button/CTA that triggers hidden file input
                console.log('Button/CTA detected, searching for hidden file input');

                // Try to find and upload to hidden file input directly first
                const hiddenFileInput = await this.findHiddenFileInput(frame, targetElement);
                if (hiddenFileInput) {
                    console.log('Found hidden file input, attempting direct upload');
                    try {
                        await hiddenFileInput.setInputFiles(tempFilePath);
                        console.log('File uploaded directly to hidden input');
                        return;
                    } catch (error) {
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
                    } catch (error) {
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

        } catch (error) {
            console.error('File upload failed:', error);
            throw error;
        } finally {
            // Clean up temporary file
            await new WaitUtils().waitForDuration(page, timeout); // Small delay to ensure file operations are complete
            try {
                await fs.unlink(tempFilePath);
                console.log(`Cleaned up temp file: ${tempFilePath}`);
            } catch (cleanupError) {
                console.warn(`Failed to cleanup temp file ${tempFilePath}:`, cleanupError.message);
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

        // Strategy 3: Look for any hidden file input on the page
        const allHiddenFileInputs = frame.locator('input[type="file"][style*="display: none"], input[type="file"][style*="visibility: hidden"], input[type="file"].hidden');
        if (await allHiddenFileInputs.count() > 0) {
            console.log('Found hidden file input on page');
            return allHiddenFileInputs.first();
        }

        // Strategy 4: Look for any file input (even if not explicitly hidden)
        const anyFileInput = frame.locator('input[type="file"]').first();
        if (await anyFileInput.count() > 0) {
            console.log('Found any file input as last resort');
            return anyFileInput;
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
}
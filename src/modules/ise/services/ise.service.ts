import { Injectable, OnModuleDestroy } from '@nestjs/common';
import { PlaywrightService } from './playwright.service';
import { ScreenshotService } from './screenshot.service';
import { FileUploadService } from './file-upload.service';
import { BrowserSessionDto } from '../dtos/browser-session.dto';
import { StreamingSessionEntity } from '../entities/streaming-session.entity';
import { Locator, Page } from 'playwright';
import { locatorDetails } from '../../locators/schema/locators.schema';
import { LocatorService } from '../../locators/services/locator.service';

interface LocatorSaveResult {
  saved: boolean;
  error?: string;
  cancelled?: boolean;
  data?: locatorDetails;
  message?: string;
}

@Injectable()
export class IseService implements OnModuleDestroy {
  private userSessions: Map<string, StreamingSessionEntity> = new Map();
  private sessionTimeout = 30 * 60 * 1000; // 30 minutes
  private cleanupInterval: NodeJS.Timeout | null = null;

  constructor(
    private readonly playwrightService: PlaywrightService,
    private readonly screenshotService: ScreenshotService,
    private readonly fileUploadService: FileUploadService,
    private readonly locatorService: LocatorService,
  ) {
    // Start cleanup timer
    this.startCleanupTimer();
  }

  // Generate unique session ID for each user
  private generateSessionId(userId?: string): string {
    const timestamp = Date.now();
    const randomId = Math.random().toString(36).substr(2, 9);
    return userId ? `${userId}_${timestamp}_${randomId}` : `user_${timestamp}_${randomId}`;
  }

  // Create new user session with isolated page
  async createUserSession(userId?: string, sessionDto?: BrowserSessionDto): Promise<string> {
    const { url = 'https://qe3.bajajfinservhealth.in', width = 1280, height = 800, context = "", actionId = "" } = sessionDto || {};

    const sessionId = this.generateSessionId(userId);

    // Create new isolated page for this user
    const page = await this.playwrightService.createBrowserSession({
      url,
      width,
      height,
    }).catch((error) => {
      return Promise.reject(error);
    });

    // Create session entity for this specific user
    const session = new StreamingSessionEntity({
      id: sessionId,
      url,
      width,
      height,
      page,
      startTime: new Date(),
      status: 'active',
      context,
    });

    this.userSessions.set(sessionId, session);

    console.log(`Browser session created for user: ${sessionId} with viewport ${width}x${height}`);
    return sessionId;
  }

  // Get page instance for specific session
  getPageBySessionId(sessionId: string) {
    const session = this.userSessions.get(sessionId);
    if (session && session.status === 'active') {
      // Update last activity time
      session.startTime = new Date();
      return session.page;
    }
    return null;
  }

  // Start browser session (legacy method - now creates session)
  async startBrowserSession(sessionDto: BrowserSessionDto): Promise<{ width: number; height: number; sessionId: string }> {
    const sessionId = await this.createUserSession(undefined, sessionDto).catch((error) => {
      throw new Error(`Failed to start browser session: ${error}`)
    });
    const { width = 1280, height = 800 } = sessionDto;
    return { width, height, sessionId };
  }

  // Close specific user session
  async closeUserSession(sessionId: string): Promise<void> {
    const session = this.userSessions.get(sessionId);
    if (session) {
      try {
        session.close(); // Mark as closed
        await this.playwrightService.closeBrowserSession(session.page);
        this.userSessions.delete(sessionId);
        console.log(`Session closed for user: ${sessionId}`);
      } catch (error) {
        console.error(`Error closing session ${sessionId}:`, error);
      }
    }
  }

  // Get session status with multi-user info
  getSessionStatus() {
    const activeSessions = Array.from(this.userSessions.values())
      .filter(session => session.status === 'active')
      .map(session => ({
        id: session.id,
        url: session.url,
        width: session.width,
        height: session.height,
        status: session.status,
        startTime: session.startTime,
        duration: session.getDuration(),
      }));

    return {
      totalSessions: this.userSessions.size,
      activeSessions: activeSessions.length,
      sessions: activeSessions,
    };
  }

  // Get all active sessions for a specific user (if userId is part of sessionId)
  getUserSessions(userId: string) {
    const userSessions = Array.from(this.userSessions.entries())
      .filter(([sessionId]) => sessionId.startsWith(userId))
      .map(([sessionId, session]) => ({
        sessionId,
        url: session.url,
        status: session.status,
        startTime: session.startTime,
        duration: session.getDuration(),
      }));

    return userSessions;
  }

  // Legacy method - now deprecated, use getPageBySessionId instead
  getCurrentPage() {
    console.warn('getCurrentPage() is deprecated. Use getPageBySessionId(sessionId) instead.');
    return null;
  }

  // Handle browser events for specific session
  async handleBrowserEvent(sessionId: string, eventData: any): Promise<any> {
    const page = this.getPageBySessionId(sessionId);
    if (!page) {
      console.warn(`No active page found for session: ${sessionId}`);
      return { type: "activePageNotFound", message: "No active page found for session" };
    }

    const session = this.userSessions.get(sessionId);
    if (!session) return { type: "activeSessionNotFound", message: "No active session found" };

    try {
      switch (eventData.type) {
        case 'click':
          await page.mouse.click(eventData.x, eventData.y);
          break;
        case 'mousemove':
          await page.mouse.move(eventData.x, eventData.y);
          break;
        case 'keydown':
          await this.handleKeyDownEvent(page, eventData);
          break;
        case 'scroll':
          await page.mouse.wheel(eventData.deltaX || 0, eventData.deltaY || 0);
          break;
        case 'navigateBack':
          await page.goBack();
          break;
        case 'drag':
          await page.mouse.move(eventData.startX, eventData.startY);
          await page.mouse.down();
          await page.mouse.move(eventData.x, eventData.y, { steps: 10 });
          await page.mouse.up();
          break;
        case 'canvasResize':
          await page.setViewportSize({ width: eventData.width, height: eventData.height });
          session.width = eventData.width;
          session.height = eventData.height;
          break;
        case 'refresh':
          await page.reload();
          break;
        case 'navigate':
          await page.goto(eventData.url);
          session.url = eventData.url;
          break;
        case 'inspectClick':
          const locatorSaveResult: LocatorSaveResult = await this.highlightElementAtCoordinates(page, eventData.x, eventData.y, session);
          return locatorSaveResult.saved ? { type: "locatorSaved", message: "Locator Saved" } : { type: "locatorNotSaved", message: locatorSaveResult.message, error: locatorSaveResult.error };
          break;
      }
      return null;
    } catch (error) {
      console.error(`Error handling browser event for session ${sessionId}:`, error);
    }
  }

  async handleKeyDownEvent(page: Page, eventData: any): Promise<void> {
    try {
      const locatorInput = page.locator('#locatorName');
      const isVisible = await locatorInput.isVisible().catch(() => false);

      if (isVisible) {
        const renameLocator = page.locator('#renameInputSection');
        if (await renameLocator.isVisible().catch(() => false))
          await this.checkAndUpdatePopupInput(page, renameLocator, eventData);
        else
          await this.checkAndUpdatePopupInput(page, locatorInput, eventData);
      } else {
        await page.keyboard.press(eventData.key);
      }

    } catch (error) {
      console.error("❌ Error:", error);
    }
  }

  async checkAndUpdatePopupInput(page: Page, locatorInput: Locator, eventData: any): Promise<void> {
    if (eventData.key.length === 1) {
      const existingText = await locatorInput.inputValue();
      const newText = `${existingText}${eventData.key}`;
      await locatorInput.fill(newText);
    }
    else {
      switch (eventData.key) {
        case 'Backspace':
          const currentValue = await locatorInput.inputValue();
          if (currentValue.length > 1) {
            await locatorInput.fill(currentValue.slice(0, -1));
          } else {
            await page.evaluate(() => {
              (document.getElementById('locatorName') as HTMLInputElement).value = '';
            });
          }
          break;

        case 'Space':
          const existingText = await locatorInput.inputValue();
          await locatorInput.fill(`${existingText} `);
          break;

        case 'Delete':
          await locatorInput.fill('');
          break;

        default:
          break;
      }
    }
  }

  // Cleanup inactive sessions
  async cleanupInactiveSessions(timeoutMinutes = 30): Promise<void> {
    const now = new Date();
    const inactiveSessions: string[] = [];

    for (const [sessionId, session] of this.userSessions.entries()) {
      if (session.status !== 'active') continue;

      const inactiveTime = now.getTime() - session.startTime.getTime();
      if (inactiveTime > timeoutMinutes * 60 * 1000) {
        inactiveSessions.push(sessionId);
      }
    }

    for (const sessionId of inactiveSessions) {
      console.log(`Cleaning up inactive session: ${sessionId}`);
      await this.closeUserSession(sessionId);
    }
  }

  // Start automatic cleanup timer
  private startCleanupTimer(): void {
    // Run cleanup every 10 minutes
    this.cleanupInterval = setInterval(async () => {
      try {
        await this.cleanupInactiveSessions();
      } catch (error) {
        console.error('Error during automatic cleanup:', error);
      }
    }, 10 * 60 * 1000); // 10 minutes
  }

  // Stop cleanup timer
  private stopCleanupTimer(): void {
    if (this.cleanupInterval) {
      clearInterval(this.cleanupInterval);
      this.cleanupInterval = null;
    }
  }

  async onModuleDestroy() {
    console.log('Cleaning up all user sessions...');

    // Stop cleanup timer
    this.stopCleanupTimer();

    // Cleanup all sessions on module destroy
    for (const [sessionId, session] of this.userSessions.entries()) {
      try {
        await this.playwrightService.closeBrowserSession(session.page);
      } catch (error) {
        console.error(`Error closing session ${sessionId}:`, error);
      }
    }
    this.userSessions.clear();
  }

  private async highlightElementAtCoordinates(page: Page, x: number, y: number, session: StreamingSessionEntity): Promise<LocatorSaveResult> {
    try {
      // Get element information and highlight it
      const isFunctionExposed = await page.evaluate(() => {
        return typeof (window as any).saveLocator === 'function';
      });

      if (!isFunctionExposed) {
        await page.exposeFunction('saveLocator', async (locatorData: locatorDetails, replaceIfExists: boolean = false) => {
          console.log('Saving locator:', locatorData);
          try {
            if (!replaceIfExists) {
              const existingLocator = await this.locatorService.findLocatorsByContext(session.context);
              console.log('Existing locator for context:', existingLocator);
              if (existingLocator) {
                const duplicateElementIndex = existingLocator.locators.findIndex(loc => loc.locatorName === locatorData.locatorName);
                console.log('Duplicate locator check:', duplicateElementIndex);
                if (duplicateElementIndex !== -1) {
                  return { success: false, message: 'Locator name already exists. Please use a different name.', isDuplicate: true };
                }
              }
            }
            await this.locatorService.addNewLocator(session.context, locatorData);
            return { success: true, message: 'Locator saved successfully!' };
          } catch (error) {
            console.error('Error saving locator:', error);
            return { success: false, message: 'Failed to save locator: ' + error.message };
          }
        });
      }
      const result = await page.evaluate<LocatorSaveResult, { x: number; y: number; }>(async (params) => {

        function getLocatorsInfoFromDom(element: HTMLElement, iframeChain: any[]): locatorDetails {
          const locatorForElement: locatorDetails = {
            locatorName: getLocatorName(element),
            locators: getUniqueXPath(element, false, iframeChain) || [],
            isFromIframe: iframeChain.length > 0 ? true : false,
            iframeSource: iframeChain.length > 0 ? iframeChain[iframeChain.length - 1].src : 'main-document',
            iframeId: iframeChain.length > 0 ? iframeChain[iframeChain.length - 1].id : null,
            iframeSrc: iframeChain.length > 0 ? iframeChain[iframeChain.length - 1].src : null,
            iframeName: iframeChain.length > 0 ? iframeChain[iframeChain.length - 1].name : null,
          };
          return locatorForElement;
        }

        //evaluate XPath and return all matching nodes
        function evaluateXpath(xpath: any, documentParam: Document | null = null) {
          // console.log(`Evaluating XPath: ${xpath}`);
          const xpathEvaluator = new XPathEvaluator();
          const expression = xpathEvaluator.createExpression(xpath);
          const result = expression.evaluate(
            documentParam || document,
            XPathResult.ORDERED_NODE_SNAPSHOT_TYPE,
          );
          return result;
        }
        function escapeXPathText(text: string) {
          if (text.indexOf("'") === -1) return "'" + text + "'";
          if (text.indexOf('"') === -1) return '"' + text + '"';
          return "concat('" + text.replace(/'/g, "',\"'\",'") + "')";
        }

        function validateUniqueXPath(xpath: string | null, element: string | null = null, documentParam: Document | null = null): string | null {
          const matches = evaluateXpath(xpath, documentParam);
          if (matches.snapshotLength === 0) {
            return null;
          }
          if (matches.snapshotLength === 1) {
            return xpath;
          }
          // const xpathIndex = prompt(`XPath "${xpath}" is not unique, found ${matches.snapshotLength} elements. Please provide an indexed XPath (e.g., //tagname[2]):`);
          const xpathIndex = getElementIndexFromXpath(matches, element);
          return `(${xpath})[${xpathIndex}]`;
        }

        function getElementIndexFromXpath(xpathResult, element) {
          for (let i = 0; i < xpathResult.snapshotLength; i++) {
            if (xpathResult.snapshotItem(i) === element) {
              return i + 1;
            }
          }
          return -1;
        }

        function isPreviousSibling(element, sibling) {
          while (element) {
            if (element === sibling) {
              return true;
            }
            element = element.previousElementSibling;
          }
          return false;
        }

        function getRootXpath(element) {
          if (element.id !== '') {
            return 'id("' + element.id + '")';
          }
          if (element === document.body) {
            return '/html/body';
          }

          let ix = 0;
          const siblings = element.parentNode.childNodes;
          for (let i = 0; i < siblings.length; i++) {
            const sibling = siblings[i];
            if (sibling === element) {
              return getRootXpath(element.parentNode) + '/' + element.tagName.toLowerCase() + '[' + (ix + 1) + ']';
            }
            if (sibling.nodeType === 1 && sibling.tagName === element.tagName) {
              ix++;
            }
          }
        }

        function getUniqueXPathFromText(element, documentParam: Document | null = null) {
          const text = element.textContent.trim().split("\n")[0];
          const tag = element.tagName.toLowerCase();
          let xpath: string | null = '';
          xpath = `//${tag}[text()=${escapeXPathText(text)}]`;
          xpath = validateUniqueXPath(xpath, element, documentParam);
          if (xpath) return xpath;
          xpath = `//${tag}[contains(text(),${escapeXPathText(text)})]`;
          xpath = validateUniqueXPath(xpath, element, documentParam);
          if (xpath) return xpath;
          xpath = `//${tag}[normalize-space(text())=${escapeXPathText(text)}]`;
          xpath = validateUniqueXPath(xpath, element, documentParam);
          if (xpath) return xpath;
          xpath = `//${tag}[normalize-space(.)=${escapeXPathText(text)}]`;
          xpath = validateUniqueXPath(xpath, element, documentParam);
          if (xpath) return xpath;
          return null;
        }

        function getUniqueXPathFromParent(element: HTMLElement) {
          const IS_RECURSIVE = true;
          const parent = element.parentElement;
          if (!parent) return null;
          const parentXpath = getUniqueXPath(parent, IS_RECURSIVE);
          if (!parentXpath || parentXpath.length === 0) return null;
          return parentXpath[0].locator + `//${element.tagName.toLowerCase()}`;

        }

        function getDocumentFromFrameChain(frameChain) {
          let doc = document;
          for (const f of frameChain) {
            if (!f.accessible) break;
            doc = f.iframe.contentDocument;
          }
          return doc;
        }


        function getUniqueXPath(element: any, isRecursiveCall: boolean = false, iframeChain: any[] = []): { type: string; locator: string; }[] | "" | null {
          if (!element || element.nodeType !== 1) return '';
          let xpath: string | null = '';
          const locators: { type: string; locator: string }[] = [];

          // Priority 1: data-testid
          if (element.hasAttribute('data-testid')) {
            xpath = `//*[@data-testid=${escapeXPathText(element.getAttribute('data-testid'))}]`;
            xpath = validateUniqueXPath(xpath, element, getDocumentFromFrameChain(iframeChain));
            if (xpath) locators.push({ "type": "data-testid", "locator": xpath });
          }

          // Priority 2: id
          if (element.id) {
            xpath = `//*[@id=${escapeXPathText(element.id)}]`;
            xpath = validateUniqueXPath(xpath, element, getDocumentFromFrameChain(iframeChain));
            if (xpath) locators.push({ "type": "id", "locator": xpath });
          }

          // Priority 3: name
          if (element.name) {
            xpath = `//*[@name=${escapeXPathText(element.name)}]`;
            xpath = validateUniqueXPath(xpath, element, getDocumentFromFrameChain(iframeChain));
            if (xpath) locators.push({ "type": "name", "locator": xpath });
          }

          // Priority 4: Placeholder
          if (element.placeholder) {
            xpath = `//*[@placeholder=${escapeXPathText(element.placeholder)}]`;
            xpath = validateUniqueXPath(xpath, element, getDocumentFromFrameChain(iframeChain));
            if (xpath) locators.push({ "type": "placeholder", "locator": xpath });
          }

          // Priority 4: text content (for buttons, links, etc.)
          const tag = element.tagName.toLowerCase();
          const textTags = ['button', 'a', 'span', 'label', 'div'];
          if (element.textContent.trim() && element.textContent.trim().length > 0) {
            xpath = getUniqueXPathFromText(element, getDocumentFromFrameChain(iframeChain));
            if (xpath) locators.push({ "type": "text", "locator": xpath });
          }

          // Priority 5: neighbor element (preceding-sibling or following-sibling with unique id/name/text)
          if (!isRecursiveCall) {
            let siblingXPath = '';
            const IS_RECURSIVE = true;
            let prev = element.previousElementSibling;
            while (prev) {
              try {
                if (prev.id || prev.hasAttribute('data-testid') || prev.name || (prev.textContent && prev.textContent.trim())) {
                  const prevUniquePath = getUniqueXPath(prev, IS_RECURSIVE, iframeChain);
                  siblingXPath = (prevUniquePath ? prevUniquePath[0].locator : prev.tagName) + `/following-sibling::*[name()='${tag}'][1]`;
                  break;
                }
              } catch (e) {
                console.error("Error while finding previous sibling:", e);
              }
              prev = prev.previousElementSibling;
            }
            if (siblingXPath) {
              xpath = validateUniqueXPath(siblingXPath, null, getDocumentFromFrameChain(iframeChain));
              if (xpath) locators.push({ "type": "preceding-sibling", "locator": siblingXPath });
            }

            let next = element.nextElementSibling;
            while (next) {
              try {
                if (next.id || next.hasAttribute('data-testid') || next.name || (next.textContent && next.textContent.trim())) {
                  const nextUniquePath = getUniqueXPath(next, IS_RECURSIVE, iframeChain);
                  siblingXPath = (nextUniquePath ? nextUniquePath[0].locator : next.tagName) + `/preceding-sibling::*[name()='${tag}'][1]`;
                  break;
                }
              } catch (e) {
                console.error("Error while finding next sibling:", e);
              }
              next = next.nextElementSibling;
            }
            if (siblingXPath) {
              xpath = validateUniqueXPath(siblingXPath, null, getDocumentFromFrameChain(iframeChain));
              if (xpath) locators.push({ "type": "following-sibling", "locator": siblingXPath });
            }
          }

          // Priority 6: class (last resort, only if class is unique among siblings)
          if (element.className) {
            const classList: string[] = Array.from(element.classList);
            if (classList.length) {
              // Check if class is unique among siblings
              const parent = element.parentNode;
              if (parent) {
                for (let cls of classList) {
                  const sameClassSiblings = Array.from(parent.children).filter(
                    (el: any) => el !== element && el.classList.contains(cls)
                  );
                  if (sameClassSiblings.length === 0) {
                    if (tag.toLowerCase() === 'svg') {
                      xpath = `//*[local-name() = 'svg' and contains(@class, ${escapeXPathText(cls)})]`;
                    } else {
                      xpath = `//${tag}[contains(@class, ${escapeXPathText(cls)})]`;
                    }
                    xpath = validateUniqueXPath(xpath, element, getDocumentFromFrameChain(iframeChain));
                    if (xpath) locators.push({ "type": "class", "locator": xpath });
                  }
                }
              }
            }
          }

          // Priority 7: label or parent relation
          if (tag === 'input' || tag === 'textarea' || tag === 'select') {
            //checking for associted label
            const labels = element.parentElement.getElementsByTagName('label');
            if (labels.length == 1) {
              const tempXpath = getUniqueXPath(labels[0], true);
              if (isPreviousSibling(labels[0], element))
                xpath = (Array.isArray(tempXpath) ? tempXpath[0]?.locator : null) + `//preceding-sibling::${tag}`;
              else
                xpath = (Array.isArray(tempXpath) ? tempXpath[0]?.locator : null) + `//following-sibling::${tag}`;

              xpath = validateUniqueXPath(xpath, element, getDocumentFromFrameChain(iframeChain));
              if (xpath) locators.push({ "type": "label", "locator": xpath });
            }
            if (labels.length > 0) {
              for (let label of labels) {
                if (label.htmlFor === element.id || label.contains(element)) {
                  const tempXpath = getUniqueXPath(labels[0], true, iframeChain);
                  xpath = (Array.isArray(tempXpath) ? tempXpath[0]?.locator : null) + `//${tag}`;
                  xpath = validateUniqueXPath(xpath, element, getDocumentFromFrameChain(iframeChain));
                  if (xpath) locators.push({ "type": "label", "locator": xpath });
                }
              }
            }
          }


          if (isRecursiveCall)
            return locators.length > 0 ? locators : null;

          // If all else fails, use tag
          // locators.push({ "type": "tag", "locator": getRootXpath(element) });
          // console.log(`Locators for element: ${element}`);
          // console.table(locators);
          // Priority 8: CSS Selector
          console.log('Generating CSS Selector for element:', element);
          const cssSelector = getUniqueCssSelector(element);
          console.log('Unique CSS Selector:', cssSelector);
          if (cssSelector) {
            locators.push({ "type": "css", "locator": cssSelector });
          }
          return locators;
        }

        function getUniqueCssSelector(el: Element | null): string | null {
          if (!el) return null;

          // Fix cross-frame instanceof issue:
          // Always check against the element's own window
          const ownerWin = el.ownerDocument.defaultView;
          if (!ownerWin) {
            console.warn("Element's owner window is null:", el);
            return null;
          }
          if (!(el instanceof ownerWin.Element)) {
            console.warn("Not a valid element:", el);
            return null;
          }

          const parts: string[] = [];

          function buildSelectorStep(element: Element): string {
            let selector = element.tagName.toLowerCase();

            // Use ID if present (strongest selector)
            if (element.id) {
              return `${selector}#${CSS.escape(element.id)}`;
            }

            // Add classes if any
            if (element.classList.length > 0) {
              selector += "." + [...element.classList]
                .map((cls) => CSS.escape(cls))
                .join(".");
            }

            // Add nth-of-type only if necessary
            const parent = element.parentNode as Element | null;
            if (parent) {
              const siblings = [...parent.children].filter(
                (child) => child.tagName === element.tagName
              );

              if (siblings.length > 1) {
                const index = siblings.indexOf(element) + 1;
                selector += `:nth-of-type(${index})`;
              }
            }

            return selector;
          }

          let current: Element | null = el;

          while (current && current.nodeType === Node.ELEMENT_NODE) {
            const step = buildSelectorStep(current);
            parts.unshift(step);

            const selector = parts.join(" > ");

            // Check uniqueness inside the correct document
            const rootDoc = current.ownerDocument;
            const matches = rootDoc.querySelectorAll(selector);

            if (matches.length === 1 && matches[0] === el) {
              return selector;
            }

            current = current.parentElement;
          }

          return parts.join(" > ");
        }

        function getLocatorName(element) {
          const attributes = ['name', 'id', 'data-testid', 'placeholder', 'alt', 'title'];
          for (const attr of attributes) {
            if (element.hasAttribute(attr)) {
              return `${attr}="${element.getAttribute(attr)}"`;
            }
          }

          // Add text content for better identification
          if (element.textContent && element.textContent.trim()) {
            const text = element.textContent.trim().substring(0, 30);
            return `${element.tagName.toLowerCase()}-"${text}"`;
          }

          return element.tagName.toLowerCase();
        }

        function deepElementFromPoint(doc, pageX, pageY) {
          const el = doc.elementFromPoint(pageX, pageY);
          if (!el) return null;

          // CASE 1: Normal element (not iframe)
          if (el.tagName !== "IFRAME") {
            return {
              element: el,
              frameChain: []
            };
          }

          // CASE 2: Click fell on an iframe → calculate local coordinates
          const rect = el.getBoundingClientRect();
          const localX = pageX - rect.left;
          const localY = pageY - rect.top;

          // CASE 3: Cross-origin iframe → cannot go inside
          if (!el.contentDocument || !el.contentWindow) {
            return {
              element: null,
              frameChain: [el]
            };
          }

          // CASE 4: Normal same-origin iframe → go deeper
          const result = deepElementFromPoint(el.contentDocument, localX, localY);


          if (result) {
            result.frameChain.unshift(el);   // add this iframe to chain
          }

          return result;
        }
        function getAbsoluteRect(element, frameChain) {
          let rect = element.getBoundingClientRect();
          let x = rect.left;
          let y = rect.top;

          // Add offsets of all parent iframes
          for (const frameEl of frameChain) {
            const frameRect = frameEl.getBoundingClientRect();
            x += frameRect.left;
            y += frameRect.top;
          }

          return {
            left: x,
            top: y,
            width: rect.width,
            height: rect.height,
            bottom: y + rect.height,
          };
        }





        const { x, y } = params;
        function deepElementFromPointNew(x, y, root: Document | ShadowRoot = document) {
          let element = root.elementFromPoint(x, y);
          if (!element) return null;

          // Enter Shadow DOM
          if (element.shadowRoot) {
            return deepElementFromPointNew(x, y, element.shadowRoot) || element;
          }

          // Enter iframe
          if (element.tagName === "IFRAME") {
            try {
              const iframe = element as HTMLIFrameElement;
              const rect = iframe.getBoundingClientRect();
              const iframeX = x - rect.left;
              const iframeY = y - rect.top;
              return deepElementFromPointNew(iframeX, iframeY, iframe.contentDocument ?? undefined);
            } catch (err) {
              // cross-domain iframe (SFDC often does this)
              return element;
            }
          }

          return element;
        }
        function deepElementFromPointWithoutRecurssion(x, y) {
          let el = document.elementFromPoint(x, y);
          if (!el) return null;

          let last: Element | null = null;

          while (el && el !== last) {
            last = el;

            // --- Enter shadow DOM ---
            const shadow = el.shadowRoot;
            if (shadow) {
              const shadowEl = shadow.elementFromPoint
                ? shadow.elementFromPoint(x, y)
                : null;

              // If shadow returns a different element, continue deeper
              if (shadowEl && shadowEl !== el) {
                el = shadowEl;
                continue;
              }
            }

            // --- Enter iframe ---
            if (el.tagName === "IFRAME") {
              try {
                const iframe = el as HTMLIFrameElement;
                const rect = iframe.getBoundingClientRect();
                const iframeX = x - rect.left;
                const iframeY = y - rect.top;

                const doc = iframe.contentDocument;
                if (doc) {
                  const iframeEl = doc.elementFromPoint(iframeX, iframeY);
                  if (iframeEl && iframeEl !== el) {
                    x = iframeX;
                    y = iframeY;
                    el = iframeEl;
                    continue;
                  }
                }
              } catch (e) {
                // cross-domain iframe, cannot go inside
              }
            }

            // No deeper element, we are done
            break;
          }

          return el;
        }

        function getAllLocators(element) {
          const locators: any[] = [];

          if (!element) return locators;

          // ID
          if (element.id) {
            const locator = { type: "cssID", locator: `#${element.id}` };
            locators.push(locator);
          }

          // Class based
          if (element.classList.length) {
            const locator = { type: "cssClass", locator: element.tagName.toLowerCase() + '.' + [...element.classList].join('.') };
            locators.push(locator);
          }

          // Data attributes
          const dataAttrs = [...element.attributes]
            .filter(a => a.name.startsWith("data-"))
            .map(a => `[${a.name}="${a.value}"]`);

          if (dataAttrs.length) {
            const locator = { type: "cssDataAttr", locator: element.tagName.toLowerCase() + dataAttrs.join('') };
            locators.push(locator);
          }
          return locators;
        }


        //----------- Helpers: CSS nth path ------------//

        function getCssNthPath(el) {
          let path: any = [];
          while (el && el.nodeType === Node.ELEMENT_NODE) {
            let index = 1;
            let sibling = el;
            while (sibling = sibling.previousElementSibling) index++;

            path.unshift(`${el.tagName.toLowerCase()}:nth-child(${index})`);
            el = el.parentElement;
          }
          return path.join(" > ");
        }


        //----------- Helpers: Full XPath ------------//

        function getFullXPath(el) {
          if (el === document.body) return "/html/body";
          let index = 0;
          const siblings = el.parentNode ? el.parentNode.childNodes : [];
          for (let i = 0; i < siblings.length; i++) {
            const sib = siblings[i];
            if (sib.nodeName === el.nodeName) index++;
            if (sib === el) {
              return getFullXPath(el.parentNode) + "/" + el.nodeName.toLowerCase() + `[${index}]`;
            }
          }
        }


        //----------- Helpers: Short XPath ------------//

        function getShortXPath(el) {
          if (el.id) return `//*[@id="${el.id}"]`;
          if (el.getAttribute("data-label"))
            return `//*[@data-label="${el.getAttribute("data-label")}"]`;

          return getFullXPath(el);
        }

        function isInsideShadowDom(element) {
          const root = element.getRootNode();
          return root instanceof ShadowRoot;
        }

        function resolveDeepElement(el, x, y) {
          let last = null;
          while (el && el !== last) {
            last = el;

            // Shadow DOM descent
            if (el.shadowRoot) {
              const inner = el.shadowRoot.elementFromPoint(x, y);
              if (inner && inner !== el) {
                el = inner;
                continue;
              }
            }

            // LWC synthetic shadow: try taking first meaningful child
            if (el.shadowRoot) {
              const firstChild = [...el.shadowRoot.querySelectorAll("*")].find(
                c => !(c instanceof HTMLSlotElement)
              );
              if (firstChild) {
                el = firstChild;
                continue;
              }
            }

            break;
          }
          return el;
        }

        function getUniversalLocators1(element) {
          if (!element) return [];

          const locators: any[] = [];
          const tag = element.tagName.toLowerCase();

          // -----------------------
          // 1. ID locator (best)
          // -----------------------
          if (element.id) {
            locators.push({
              type: "css",
              locator: `#${element.id}`
            });
          }

          // -----------------------
          // 2. Data attributes
          // -----------------------
          const dataAttrs = [...element.attributes]
            .filter(a => a.name.startsWith("data-"))
            .map(a => `[${a.name}="${a.value}"]`);

          if (dataAttrs.length) {
            locators.push({
              type: "css",
              locator: `${tag}${dataAttrs.join("")}`
            });
          }

          // -----------------------
          // 3. Class based selectors
          // -----------------------
          if (element.classList.length) {
            locators.push({
              type: "css",
              locator: `${tag}.${[...element.classList].join('.')}`
            });
          }

          // -----------------------
          // 4. Text content selector
          // Works for shadow/LWC internal <span>, <a>, <button>
          // -----------------------
          const txt = element.textContent?.trim();
          if (txt && txt.length > 0 && txt.length < 80) {
            locators.push({
              type: "text",
              locator: `text="${txt}"`
            });
          }

          // -----------------------
          // 5. Role + name locator
          // -----------------------
          const role = element.getAttribute("role");
          if (role && txt) {
            locators.push({
              type: "role",
              locator: `role=${role}[name="${txt}"]`
            });
          }

          // -----------------------
          // 6. CSS nth-child up the DOM tree
          // -----------------------
          const nth = getNthSelector(element);
          if (nth) {
            locators.push({
              type: "css",
              locator: nth
            });
          }

          // -----------------------
          // 7. Short XPath
          // -----------------------
          const shortXPath = getXPath(element, false);
          if (shortXPath) {
            locators.push({
              type: "xpath",
              locator: shortXPath
            });
          }

          // -----------------------
          // 8. Full XPath (fallback)
          // -----------------------
          const fullXPath = getXPath(element, true);
          if (fullXPath) {
            locators.push({
              type: "xpath",
              locator: fullXPath
            });
          }

          // Sort by reliability score
          locators.sort((a, b) => b.score - a.score);

          return locators;
        }

        function getUniversalLocators2(element) {
          const locators: any[] = [];

          // ================================================
          // UTILITY: Resolve slot assigned element
          // ================================================
          function resolveSlot(el) {
            if (el instanceof HTMLSlotElement) {
              const assigned = el.assignedElements();
              return assigned.length ? assigned[0] : el;
            }
            return el;
          }
          element = resolveSlot(element);

          // ================================================
          // UTILITY: Generate a strict CSS selector
          // ================================================
          function buildCSS(el) {
            if (el.id) return `#${el.id}`;

            const parts: any[] = [];
            let current = el;

            while (current && current.nodeType === 1) {
              let s = current.nodeName.toLowerCase();

              if (current.classList.length)
                s += "." + [...current.classList].join(".");

              // nth-of-type for siblings
              if (current.parentElement) {
                const same = [...current.parentElement.children].filter(n => n.nodeName === current.nodeName);
                if (same.length > 1) {
                  s += `:nth-of-type(${same.indexOf(current) + 1})`;
                }
              }

              parts.unshift(s);

              if (current.id) break;
              current = current.parentElement;
            }

            return parts.join(" > ");
          }

          // ================================================
          // UTILITY: Build XPath
          // ================================================
          function buildXPath(el) {
            if (el.id) return `//*[@id="${el.id}"]`;

            const parts: any[] = [];
            let current = el;

            while (current && current.nodeType === 1) {
              let index = 1;
              let sibling = current.previousElementSibling;

              while (sibling) {
                if (sibling.nodeName === current.nodeName) index++;
                sibling = sibling.previousElementSibling;
              }

              parts.unshift(`${current.nodeName}[${index}]`);

              const root = current.getRootNode();
              current = current.parentElement || root.host;
            }

            return "//" + parts.join("/");
          }

          // ================================================
          // SHADOW DOM CHAIN (open + closed best effort)
          // ================================================
          function getShadowChain(el) {
            const chain: any[] = [];
            let cur = el;

            while (cur) {
              const root = cur.getRootNode();
              if (root instanceof ShadowRoot) {
                chain.unshift(buildCSS(root.host));
              }
              cur = root.host;
            }

            return chain;
          }

          const shadowChain = getShadowChain(element);

          // ================================================
          // IFRAME CHAIN
          // ================================================
          function getIframeChain(el) {
            const chain: any[] = [];
            let doc = el.ownerDocument;

            while (doc.defaultView && doc.defaultView.frameElement) {
              const frame = doc.defaultView.frameElement;
              chain.unshift(buildCSS(frame));
              doc = frame.ownerDocument;
            }

            return chain;
          }

          const iframeChain = getIframeChain(element);

          // ================================================
          // ADD: Pure CSS
          // ================================================
          const css = buildCSS(element);
          locators.push({ type: "css", locator: css });

          // ================================================
          // ADD: XPath
          // ================================================
          const xpath = buildXPath(element);
          locators.push({ type: "xpath", locator: xpath });

          // ================================================
          // ADD: Playwright strict text
          // ================================================
          if (element.textContent && element.textContent.trim().length > 0) {
            locators.push({
              type: "text",
              locator: `text="${element.textContent.trim()}"`
            });
          }

          // ================================================
          // ADD: Playwright CHAINS → iframe → shadow → CSS
          // Example:
          // frameLocator("#f1").frameLocator("#f2")
          //   .locator("css=button.btn-primary")
          // ================================================
          function buildPWChain(iframeChain, shadowChain, finalCss) {
            let chain = "";

            iframeChain.forEach(f => {
              chain += `frameLocator("${f}").`;
            });

            shadowChain.forEach(s => {
              chain += `locator("${s}").`;
            });

            chain += `locator("${finalCss}")`;
            return chain;
          }

          const pwChain = buildPWChain(iframeChain, shadowChain, css);

          locators.push({
            type: "pw-chain",
            locator: pwChain
          });

          return locators;
        }

        function getUniversalLocatorsLatestWorking(el: HTMLElement) {
          const locators: any[] = [];

          const tag = el.tagName.toLowerCase();
          const text = getDeepText(el);
          console.log('Element text content:', text);



          // --- 2. data-label ---
          const dataLabel = el.getAttribute("data-label");
          if (dataLabel) {
            locators.push({
              type: "data-label",
              locator: `${tag}[data-label="${dataLabel}"]`
            });
          }

          // --- 3. data-field (used in record forms) ---
          const dataField = el.getAttribute("data-field");
          if (dataField) {
            locators.push({
              type: "data-field",
              locator: `[data-field="${dataField}"]`
            });
          }

          // --- 4. role + name (Playwright recommended) ---
          const role = el.getAttribute("role");
          if (role && text) {
            locators.push({
              type: "role",
              locator: `role=${role}[name="${text}"]`
            });
          }
          // --- 5. tag + attribute ---
          ["name", "aria-label", "title"].forEach(attr => {
            const v = el.getAttribute(attr);
            if (v) {
              locators.push({
                type: attr,
                locator: `${tag}[${attr}="${v}"]`
              });
            }
          });

          // --- 1. Text-based locator ---
          if (text && text.length < 80) {
            locators.push({
              type: "text",
              locator: `text="${text}"`
            });
          }
          if (el.shadowRoot) {
            locators.push({
              type: "shadow-text",
              locator: `${el.tagName.toLowerCase()} >> text="${text}"`
            });
          }

          locators.push({
            type: "hasText",
            locator: `${tag}[has-text="${text}"]`
          });



          return locators;
        }
        function getAllElementsIncludingShadow(root: Document | ShadowRoot = document) {
          const all: HTMLElement[] = [];
          const walker = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT);

          while (walker.nextNode()) {
            const el = walker.currentNode as HTMLElement;
            all.push(el);

            // Shadow DOM recursion
            if (el.shadowRoot) {
              all.push(...getAllElementsIncludingShadow(el.shadowRoot));
            }
          }
          return all;
        }

        function isUniqueSelector(selector: string): boolean {
          const all = getAllElementsIncludingShadow();
          let count = 0;

          for (const el of all) {
            try {
              if (el.matches(selector)) count++;
            } catch (_) { }
          }
          return count === 1;
        }

        function isUniquePlaywrightSelector(selector, el) {
          try {
            // 1. text="X"
            if (selector.startsWith("text=") || selector.startsWith("text=\"")) {
              const value = selector.replace(/^text="?|"?$/g, "");
              const matches = [...document.querySelectorAll("*")]
                .filter(x => x.textContent.trim() === value);
              return matches.length === 1 && matches[0] === el;
            }

            // 2. role=tab[name="X"]
            if (selector.startsWith("role=")) {
              const m = selector.match(/^role=([^[]+)\[name="(.+)"\]$/);
              if (!m) return false;

              const role = m[1];
              const name = m[2];

              const matches = [...document.querySelectorAll(`[role="${role}"]`)]
                .filter(x => getDeepText(x) === name);

              return matches.length === 1 && matches[0] === el;
            }

            // 3. CSS only
            const cssOnly = selector.includes(":has-text") ? null : selector;
            if (cssOnly) {
              const nodes = document.querySelectorAll(cssOnly);
              return nodes.length === 1 && nodes[0] === el;
            }

            // 4. :has-text("X")
            if (selector.includes(":has-text")) {
              const [_, tag, txt] = selector.match(/(.*):has-text\("(.*)"\)/);
              const candidates = [...document.querySelectorAll(tag)]
                .filter(x => x.textContent.trim() === txt);

              return candidates.length === 1 && candidates[0] === el;
            }
          } catch (e) {
            return false;
          }

          return false;
        }


        function makeSelectorUnique(selector, el) {
          if (isUniquePlaywrightSelector(selector, el)) return selector;

          const tag = el.tagName.toLowerCase();

          // Add stable LWC classes
          if (el.classList.length) {
            const classSelector = selector + [...el.classList].map(c => "." + c).join("");
            if (isUniquePlaywrightSelector(classSelector, el)) return classSelector;
          }

          // nth-of-type fallback
          if (el.parentElement) {
            const siblings = [...el.parentElement.children]
              .filter(n => n.tagName === el.tagName);

            const index = siblings.indexOf(el) + 1;
            const nth = `${selector}:nth-of-type(${index})`;

            if (isUniquePlaywrightSelector(nth, el)) return nth;
          }

          // Full parent chain (shadow safe)
          let chain = selector;
          let cur = el;

          while (cur && cur !== document.body) {
            const tag = cur.tagName.toLowerCase();
            let part = tag;

            if (cur.classList.length) {
              part += "." + [...cur.classList].join(".");
            }

            chain = `${part} >> ${chain}`;

            if (isUniquePlaywrightSelector(chain, el)) return chain;

            cur = cur.parentElement;
          }

          return selector;
        }



        function getUniversalLocators(el: HTMLElement) {
          const locators: any[] = [];

          const tag = el.tagName.toLowerCase();
          const text = getDeepText(el);

          function pushUnique(type: string, selector: string) {
            const uniqueSelector = makeSelectorUnique(selector, el);
            locators.push({
              type,
              locator: uniqueSelector
            });
          }

          // --- 2. data-label ---
          const dataLabel = el.getAttribute("data-label");
          if (dataLabel) {
            pushUnique("data-label", `${tag}[data-label="${dataLabel}"]`);
          }

          // --- 3. data-field ---
          const dataField = el.getAttribute("data-field");
          if (dataField) {
            pushUnique("data-field", `[data-field="${dataField}"]`);
          }

          // --- 4. role + name ---
          const role = el.getAttribute("role");
          if (role && text) {
            pushUnique("role", `${tag}[role="${role}"][name="${text}"]`);
          }

          // --- 5. tag + attributes ---
          ["name", "aria-label", "title"].forEach(attr => {
            const v = el.getAttribute(attr);
            if (v) {
              pushUnique(attr, `${tag}[${attr}="${v}"]`);
            }
          });

          // --- 1. text locator ---
          if (text && text.length < 80) {
            pushUnique("text", `${tag}:has-text("${text}")`);
          }

          // Shadow DOM text
          if (el.shadowRoot && text) {
            pushUnique("shadow-text", `${tag} >> text="${text}"`);
          }

          // hasText
          pushUnique("hasText", `${tag}[has-text="${text}"]`);

          return locators;
        }


        function getDeepText(el) {
          if (!el) return "";

          // if element has shadow root → extract text inside it
          if (el.shadowRoot) {
            return el.shadowRoot.textContent.trim();
          }

          // fallback to normal textContent
          return el.textContent?.trim() ?? "";
        }




        function getNthSelector(el) {
          let cur = el;
          const path: any[] = [];

          while (cur && cur.nodeType === 1 && cur !== document.body) {
            const parent = cur.parentNode;
            if (!parent) break;

            const tag = cur.tagName.toLowerCase();
            const siblings = [...parent.children];
            const index = siblings.indexOf(cur) + 1;

            path.unshift(`${tag}:nth-child(${index})`);
            cur = parent;
          }

          return path.length ? path.join(" > ") : null;
        }

        function getXPath(el, full = false) {
          if (el.id && !full) {
            return `//*[@id="${el.id}"]`;
          }

          const parts: any[] = [];
          while (el && el.nodeType === 1) {
            const tag = el.tagName.toLowerCase();
            const index =
              [...el.parentNode?.children || []].filter(n => n.tagName === el.tagName).indexOf(el) + 1;

            parts.unshift(`${tag}[${index}]`);
            el = el.parentNode;
          }
          return "/" + parts.join("/");
        }

        function promoteToActionable(el) {
          if (!el) return null;

          let cur = el;

          while (cur) {
            const tag = cur.tagName?.toLowerCase();

            // ✔ Actionable check
            if (
              tag === "button" ||
              tag === "a" ||
              cur.getAttribute("role") === "button" ||
              cur.closest?.("button, a") // <- SUPER IMPORTANT (covers LWC)
            ) {
              return cur.closest("button, a") || cur;
            }

            // ✔ If inside shadow → always climb via host FIRST
            const root = cur.getRootNode();
            if (root && root instanceof ShadowRoot && root.host) {
              cur = root.host;
              continue;
            }

            // ✔ Only outside shadow: use parentElement
            if (!(root instanceof ShadowRoot) && cur.parentElement) {
              cur = cur.parentElement;
              continue;
            }

            break;
          }

          return el;
        }
        function makeUniqueSelector(el: HTMLElement): string {
          if (!el) return "";

          const tag = el.tagName.toLowerCase();

          // 1) Try ID (always unique if exists)
          if (el.id) {
            const sel = `${tag}#${el.id}`;
            if (isUniqueSelector(sel)) return sel;
          }

          // 2) Try tag.class1.class2...
          if (el.classList.length > 0) {
            const sel = `${tag}.${[...el.classList].join('.')}`;
            if (isUniqueSelector(sel)) return sel;
          }

          // 3) Try attribute combinations (data-label, name, aria-label, title)
          const attrs = ["data-label", "data-field", "name", "aria-label", "title"];
          for (const a of attrs) {
            const v = el.getAttribute(a);
            if (v) {
              const sel = `${tag}[${a}="${v}"]`;
              if (isUniqueSelector(sel)) return sel;
            }
          }

          // 4) Try nth-of-type
          const parent = el.parentElement;
          if (parent) {
            const siblings = [...parent.children].filter(x => x.tagName === el.tagName);
            const index = siblings.indexOf(el) + 1;
            const sel = `${tag}:nth-of-type(${index})`;
            if (isUniqueSelector(sel)) return sel;
          }

          // 5) Build full parent chain
          let path = tag;
          let cur: HTMLElement | null = el;

          while (cur && cur !== document.body) {
            let part = cur.tagName.toLowerCase();

            if (cur.id) {
              part += `#${cur.id}`;
              path = path === tag ? part : `${part} > ${path}`;
              if (isUniqueSelector(path)) return path;
            }

            if (cur.classList.length) {
              part += "." + [...cur.classList].join(".");
              path = path === tag ? part : `${part} > ${path}`;
              if (isUniqueSelector(path)) return path;
            }

            // fallback to nth-of-type for each parent
            const p = cur.parentElement;
            if (p) {
              const siblings = [...p.children].filter(x => x.tagName === cur?.tagName);
              const idx = siblings.indexOf(cur) + 1;
              part = `${cur.tagName.toLowerCase()}:nth-of-type(${idx})`;
              path = `${part} > ${path}`;
              if (isUniqueSelector(path)) return path;
            }

            cur = cur.parentElement;
          }

          // 6) Last resort: full path from document root
          return path; // may not be unique but best-effort fallback
        }





        function getAllNodes(root: Document | ShadowRoot = document): any[] {
          const out: any[] = [];
          const walker = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT);

          while (walker.nextNode()) {
            const el = walker.currentNode as HTMLElement;
            out.push(el);

            if (el.shadowRoot) {
              out.push(...getAllNodes(el.shadowRoot));
            }
          }
          return out;
        }

        // --- Playwright-valid uniqueness check ---
        function matchesPlaywright(selector, el) {
          try {
            // ---------- text="X" ----------
            if (selector.startsWith("text=")) {
              const v = selector.replace(/^text="/, "").replace(/"$/, "");
              const all = getAllNodes().filter(x => x.textContent.trim() === v);
              return all.length === 1 && all[0] === el;
            }

            // ---------- role=button[name="X"] ----------
            if (selector.startsWith("role=")) {
              const m = selector.match(/^role=([^[]+)\[name="(.+)"\]$/);
              if (!m) return false;
              const role = m[1], name = m[2];

              const all: any[] = getAllNodes().filter(x =>
                x.getAttribute("role") === role &&
                x.textContent.trim() === name
              );

              return all.length === 1 && all[0] === el;
            }

            // ---------- css= ----------
            if (selector.startsWith("css=")) {
              const css = selector.replace(/^css=/, "");
              const all = [...document.querySelectorAll(css)];
              return all.length === 1 && all[0] === el;
            }

            return false;
          } catch {
            return false;
          }
        }

        // --- make any selector unique (Playwright style) ---
        function makePWUnique(selector, el) {
          if (matchesPlaywright(selector, el)) return selector;

          // 1) Add classes
          if (el.classList.length) {
            const cls = [...el.classList].map(c => "." + c).join("");
            const s2 = selector + cls;
            if (matchesPlaywright(s2, el)) return s2;
          }

          // 2) nth-of-type
          if (el.parentElement) {
            const siblings = [...el.parentElement.children]
              .filter(n => n.tagName === el.tagName);
            const index = siblings.indexOf(el) + 1;
            const s3 = `${selector}:nth-of-type(${index})`;
            if (matchesPlaywright(s3, el)) return s3;
          }

          // 3) Build parent → child chain for shadow & DOM
          let chain = selector;
          let cur = el;

          while (cur && cur !== document.body) {
            let part = `css=${cur.tagName.toLowerCase()}`;
            if (cur.classList.length)
              part += "." + [...cur.classList].join(".");

            chain = `${part} >> ${chain}`;
            if (matchesPlaywright(chain, el)) return chain;

            cur = cur.parentElement;
          }

          return selector;
        }

        // ---------------- Main API ----------------
        function getUniversalPlaywrightLocators(el) {
          const out: any[] = [];
          const tag = el.tagName.toLowerCase();
          const text = el.textContent.trim();

          function push(type, raw) {
            const selector = makePWUnique(raw, el);
            out.push({ type, locator: selector });
          }

          // --- 1. TEXT ---
          if (text && text.length < 100) {
            push("text", `text="${text}"`);
            push("css-has-text", `css=${tag}:has-text("${text}")`);
          }

          // --- 2. ROLE ---
          const role = el.getAttribute("role");
          if (role && text) {
            push("role", `role=${role}[name="${text}"]`);
          }

          // --- 3. DATA ATTRS ---
          const dataLabel = el.getAttribute("data-label");
          if (dataLabel) push("data-label", `css=${tag}[data-label="${dataLabel}"]`);

          const dataField = el.getAttribute("data-field");
          if (dataField) push("data-field", `css=[data-field="${dataField}"]`);

          // --- 4. GENERIC ATTRIBUTES ---
          ["name", "aria-label", "title"].forEach(attr => {
            const v = el.getAttribute(attr);
            if (v) push(attr, `css=${tag}[${attr}="${v}"]`);
          });

          // --- 5. PURE CSS ---
          push("css-tag", `css=${tag}`);

          if (el.id) push("css-id", `css=${tag}#${el.id}`);

          if (el.classList.length) {
            push("css-class", `css=${tag}.${[...el.classList].join(".")}`);
          }

          // nth-of-type fallback
          if (el.parentElement) {
            const siblings = [...el.parentElement.children]
              .filter(n => n.tagName === el.tagName);
            const idx = siblings.indexOf(el) + 1;
            push("nth-of-type", `css=${tag}:nth-of-type(${idx})`);
          }

          return out;
        }

        // SelectorEngineV3.ts
        interface SelectorResult {
          type: string;      // e.g. "role", "text", "attr", "structural", "ancestor", "shadow-chain", "absolute"
          locator: string;   // Playwright-valid locator string, e.g. 'role=button[name="Edit"]' or 'css=div.foo >> text="Edit"'
          score: number;     // lower = better (used to sort best-first)
          reason?: string;   // human-readable reason
        }

        interface GenerateOptions {
          maxDepth?: number;         // how many ancestors to climb
          requireVisible?: boolean;  // verify matched node is visible
          maxResults?: number;       // how many results to return
        }

        const SelectorEngineV3 = (() => {
          // Config defaults
          const DEFAULT_MAX_DEPTH = 12;
          const DEFAULT_VISIBLE_REQUIRED = true;
          const DEFAULT_MAX_RESULTS = 8;

          // ----------------- Utilities -----------------
          function normText(s: string | null | undefined): string {
            return (s || "").toString().trim().replace(/\s+/g, " ");
          }

          function nodeIsVisible(el: Element | null): boolean {
            if (!el) return false;
            try {
              const style = getComputedStyle(el);
              if (style.visibility === "hidden" || style.display === "none" || parseFloat(style.opacity || "1") === 0) return false;
              const r = el.getBoundingClientRect();
              if (r.width === 0 && r.height === 0) return false;
              return true;
            } catch {
              return false;
            }
          }

          // Walk subtree including native shadow roots
          function getAllNodes(root: Document | ShadowRoot | Element = document): Element[] {
            const out: Element[] = [];
            const walker = document.createTreeWalker(root as Node, NodeFilter.SHOW_ELEMENT);
            while (walker.nextNode()) {
              const node = walker.currentNode as Element;
              out.push(node);
              // dive into native shadow roots
              try {
                const el = node as HTMLElement;
                if (el.shadowRoot) {
                  out.push(...getAllNodes(el.shadowRoot));
                }
              } catch { }
            }
            return out;
          }

          // nth-of-type among element tag siblings
          function nthOfTypeIndex(el: Element): number {
            const p = el.parentElement;
            if (!p) return 1;
            const same = Array.from(p.children).filter(ch => ch.tagName === el.tagName);
            return same.indexOf(el) + 1;
          }

          // prefer stable attributes
          function stableAttrs(el: Element): { attr: string; value: string }[] {
            const prefer = ["id", "data-testid", "data-test", "data-id", "data-label", "data-key", "part", "name", "aria-label", "title"];
            const out: { attr: string; value: string }[] = [];
            for (const a of prefer) {
              const v = el.getAttribute && el.getAttribute(a);
              if (v) out.push({ attr: a, value: v });
            }
            return out;
          }

          // ----------------- Playwright-like selector evaluator (shadow-aware) -----------------
          // Supports: text=..., role=..., css=..., and chains with >>.
          // Returns matched elements (can be 0..n). Uses getAllNodes to search across shadow roots.
          function evaluateSelector(selector: string): Element[] {
            try {
              const parts = selector.split(">>").map(p => p.trim()).filter(Boolean);
              let scopes: (Document | ShadowRoot | Element)[] = [document];

              for (const raw of parts) {
                let engine: "css" | "text" | "role" = "css";
                let val = raw;

                if (raw.startsWith("text=")) { engine = "text"; val = raw.replace(/^text=/, ""); }
                else if (raw.startsWith("role=")) { engine = "role"; val = raw.replace(/^role=/, ""); }
                else if (raw.startsWith("css=")) { engine = "css"; val = raw.replace(/^css=/, ""); }

                const next: Element[] = [];
                for (const sc of scopes) {
                  // getAllNodes in scope (handles nested shadow roots under sc)
                  const candidates = getAllNodes(sc as any);

                  if (engine === "text") {
                    const txt = normText(val).replace(/^"|"$/g, "");
                    for (const c of candidates) {
                      if (normText(c.textContent) === txt) next.push(c);
                    }
                    continue;
                  }

                  if (engine === "role") {
                    const m = val.match(/^([^\[]+)(?:\[name="(.+)"\])?$/);
                    if (!m) continue;
                    const roleName = m[1];
                    const nameVal = m[2];
                    for (const c of candidates) {
                      if (c.getAttribute && c.getAttribute("role") === roleName) {
                        if (nameVal) {
                          if (normText(c.textContent) === normText(nameVal)) next.push(c);
                        } else next.push(c);
                      }
                    }
                    continue;
                  }

                  // engine === "css"
                  // support Playwright extension :has-text("x") in value
                  const hasTextMatch = val.match(/^(.*):has-text\("([\s\S]*)"\)$/);
                  if (hasTextMatch) {
                    const baseSel = hasTextMatch[1] || "*";
                    const txt = normText(hasTextMatch[2]);
                    for (const c of candidates) {
                      try {
                        if ((baseSel === "*" || c.matches(baseSel)) && normText(c.textContent) === txt) next.push(c);
                      } catch { }
                    }
                  } else {
                    for (const c of candidates) {
                      try {
                        if (c.matches && c.matches(val)) next.push(c);
                      } catch { }
                    }
                  }
                }

                scopes = Array.from(new Set(next));
                if (!scopes.length) return [];
              }

              return scopes as Element[];
            } catch {
              return [];
            }
          }

          // verify selector is unique and points to target and optionally visible
          function isUniqueForTarget(selector: string, target: Element, requireVisible: boolean): boolean {
            const found = evaluateSelector(selector);
            if (found.length !== 1) return false;
            if (found[0] !== target) return false;
            if (requireVisible && !nodeIsVisible(found[0])) return false;
            return true;
          }

          // ----------------- Candidate builders -----------------

          // Build primary element-level candidates (text, role, stable attrs, classes, tag, nth)
          function buildElementLevel(el: Element): { type: string; locator: string; reason?: string }[] {
            const out: { type: string; locator: string; reason?: string }[] = [];
            const tag = el.tagName.toLowerCase();
            const text = normText(el.textContent);

            if (text) {
              out.push({ type: "text", locator: `text="${text}"`, reason: "exact text" });
              out.push({ type: "css-has-text", locator: `css=${tag}:has-text("${text}")`, reason: "tag has-text" });
            }

            const role = el.getAttribute && el.getAttribute("role");
            if (role && text) out.push({ type: "role", locator: `role=${role}[name="${text}"]`, reason: "role + name" });
            else if (role) out.push({ type: "role", locator: `role=${role}`, reason: "role only" });

            // stable attrs
            for (const a of stableAttrs(el)) {
              if (a.attr === "id") out.push({ type: "attr-id", locator: `css=${tag}#${CSS.escape(a.value)}`, reason: "id" });
              else out.push({ type: `attr-${a.attr}`, locator: `css=${tag}[${a.attr}="${a.value}"]`, reason: a.attr });
            }

            // classes if present
            if ((el.classList && el.classList.length)) {
              const cls = [...el.classList].map(c => CSS.escape(c)).join(".");
              out.push({ type: "class", locator: `css=${tag}.${cls}`, reason: "class list" });
            }

            // tag and nth
            out.push({ type: "tag", locator: `css=${tag}`, reason: "tag only" });
            out.push({ type: "nth", locator: `css=${tag}:nth-of-type(${nthOfTypeIndex(el)})`, reason: "nth-of-type" });

            return out;
          }

          // Build relational sibling anchors: sibling with stable attr or text then child
          function buildSiblingRelational(el: Element): { type: string; locator: string; reason?: string }[] {
            const out: { type: string; locator: string; reason?: string }[] = [];
            const parent = el.parentElement;
            if (!parent) return out;
            const tag = el.tagName.toLowerCase();

            for (const sib of Array.from(parent.children)) {
              if (sib === el) continue;
              const sText = normText(sib.textContent);
              const sAttrs = stableAttrs(sib);
              const sTag = sib.tagName.toLowerCase();

              if (sAttrs.length) {
                const a = sAttrs[0];
                const anchor = a.attr === "id" ? `css=${sTag}#${CSS.escape(a.value)}` : `css=${sTag}[${a.attr}="${a.value}"]`;
                out.push({ type: "sibling-attr", locator: `${anchor} >> css=${tag}`, reason: "sibling anchor by attr" });
              }
              if (sText && sText.length < 120) {
                out.push({ type: "sibling-text", locator: `text="${sText}" >> css=${tag}`, reason: "sibling anchor by text" });
              }
            }
            return out;
          }

          // Build ancestor relational selectors up to maxDepth
          function buildAncestorRelational(el: Element, maxDepth: number): { type: string; locator: string; reason?: string }[] {
            const out: { type: string; locator: string; reason?: string }[] = [];
            const ancestors: Element[] = [];
            let cur: Element | null = el;
            let depth = 0;

            while (cur && depth < maxDepth) {
              ancestors.push(cur);
              const root = cur.getRootNode();
              if (root instanceof ShadowRoot && (root as ShadowRoot).host) cur = (root as ShadowRoot).host as Element;
              else cur = cur.parentElement;
              depth++;
            }

            const tag = el.tagName.toLowerCase();
            // start from nearest parent (index 1)
            for (let i = 1; i < ancestors.length; i++) {
              const anchor = ancestors[i];
              const aTag = anchor.tagName.toLowerCase();
              const aText = normText(anchor.textContent);
              const aAttrs = stableAttrs(anchor);

              if (aAttrs.length) {
                const a = aAttrs[0];
                const anchorSel = a.attr === "id" ? `css=${aTag}#${CSS.escape(a.value)}` : `css=${aTag}[${a.attr}="${a.value}"]`;
                out.push({ type: "ancestor-attr", locator: `${anchorSel} >> css=${tag}`, reason: "ancestor attr anchor" });
                // more precise child attr if available
                const childAttrs = stableAttrs(el);
                if (childAttrs.length) {
                  const c = childAttrs[0];
                  if (c.attr !== "id") out.push({ type: "ancestor-attr-child-attr", locator: `${anchorSel} >> css=${tag}[${c.attr}="${c.value}"]`, reason: "ancestor attr -> child attr" });
                }
              }

              if (aText && aText.length < 120) {
                out.push({ type: "ancestor-text", locator: `text="${aText}" >> css=${tag}`, reason: "ancestor text anchor" });
              }
            }
            return out;
          }

          // Build a shadow host chain selector (walk host boundaries and form css=host >> css=inner >> ...)
          function buildShadowChain(el: Element, maxDepth: number): { type: string; locator: string; reason?: string }[] {
            const chainParts: string[] = [];
            const results: { type: string; locator: string; reason?: string }[] = [];
            const shadowHosts: Element[] = [];

            // build from element up to maxDepth, recording host boundaries
            let cur: Element | null = el;
            let depth = 0;
            while (cur && depth < maxDepth) {
              const sel = buildSimpleElementSelector(cur);
              chainParts.unshift(`css=${sel}`);
              const root = cur.getRootNode();
              if (root instanceof ShadowRoot && root.host) {
                const host = root.host as Element;
                shadowHosts.unshift(host);
                // include host as part of chain as host selector (do not dive into host's internal internals here)
                const hostSel = buildSimpleElementSelector(host);
                chainParts.unshift(`css=${hostSel}`); // host above element
                cur = host.parentElement;
              } else {
                cur = cur.parentElement;
              }
              depth++;
            }

            // produce progressive chains (short → longer)
            for (let i = chainParts.length - 1; i >= 0; i--) {
              const parts = chainParts.slice(i);
              if (!parts.length) continue;
              const locator = parts.join(" >> ");
              results.push({ type: "shadow-chain", locator, reason: "shadow / host chain" });
            }

            // Additional strategies for Shadow DOM stability
            if (shadowHosts.length > 0 && chainParts.length > 0) {
              // Strategy: Shadow host with stable attributes + element with attributes
              const attrs = stableAttrs(el);
              if (attrs.length > 0) {
                for (let i = 0; i < Math.min(3, attrs.length); i++) {
                  const attr = attrs[i];
                  const tag = el.tagName.toLowerCase();
                  const attrSel = attr.attr === "id" ? `${tag}#${CSS.escape(attr.value)}` : `${tag}[${attr.attr}="${attr.value}"]`;
                  const fullChain = chainParts.slice(0, -1).join(" >> ") + (chainParts.length > 1 ? " >> " : "") + `css=${attrSel}`;
                  results.push({ type: "shadow-chain-attr", locator: fullChain, reason: "shadow chain with stable attr" });
                }
              }

              // Strategy: Include text content if available and short
              const text = el.textContent?.trim();
              if (text && text.length > 0 && text.length < 50) {
                const escapedText = text.replace(/"/g, '\\"');
                const tag = el.tagName.toLowerCase();
                const textSel = `${tag}:has-text("${escapedText}")`;
                const fullChainText = chainParts.slice(0, -1).join(" >> ") + (chainParts.length > 1 ? " >> " : "") + `css=${textSel}`;
                results.push({ type: "shadow-chain", locator: fullChainText, reason: "shadow chain with text" });
              }

              // Strategy: Custom element direct access
              const elTag = el.tagName.toLowerCase();
              if (elTag.includes("-")) {
                results.push({ type: "shadow-chain", locator: `css=${elTag}`, reason: "direct custom element" });

                // With class if present
                if (el.classList && el.classList.length) {
                  const classes = [...el.classList].filter(c => c && !/^\d/.test(c)).slice(0, 2);
                  if (classes.length > 0) {
                    const classStr = classes.map(c => CSS.escape(c)).join(".");
                    results.push({ type: "shadow-chain", locator: `css=${elTag}.${classStr}`, reason: "custom element with class" });
                  }
                }
              }
            }

            return results;
          }

          // Build absolute (full) chain using nth-of-type / classes / ids (last resort)
          function buildAbsoluteChain(el: Element, maxDepth: number): string | null {
            const parts: string[] = [];
            let cur: Element | null = el;
            let depth = 0;
            while (cur && depth < maxDepth) {
              const sel = buildSimpleElementSelector(cur);
              const tag = cur.tagName.toLowerCase();
              const cls = cur.classList && cur.classList.length ? "." + [...cur.classList].map(c => CSS.escape(c)).join(".") : "";
              const nth = nthOfTypeIndex(cur);
              parts.unshift(`${tag}${cls}:nth-of-type(${nth})`);
              const root = cur.getRootNode();
              if (root instanceof ShadowRoot && root.host) {
                const host = root.host as Element;
                parts.unshift(host.tagName.toLowerCase() + (host.classList.length ? "." + [...host.classList].map(c => CSS.escape(c)).join(".") : ""));
                cur = host.parentElement;
              } else {
                cur = cur.parentElement;
              }
              depth++;
            }
            return parts.length ? `css=${parts.join(" > ")}` : null;
          }

          // build a concise selector for single element (id > data-* > aria > class > tag)
          function buildSimpleElementSelector(el: Element): string {
            const tag = el.tagName.toLowerCase();
            if (el.id) return `${tag}#${CSS.escape(el.id)}`;
            const attrs = stableAttrs(el);
            if (attrs.length) {
              const a = attrs[0];
              return a.attr === "id" ? `${tag}#${CSS.escape(a.value)}` : `${tag}[${a.attr}="${a.value}"]`;
            }
            if (el.classList && el.classList.length) return `${tag}.${[...el.classList].map(c => CSS.escape(c)).join(".")}`;
            return tag;
          }

          // ----------------- Scoring function (lower = better) -----------------
          function scoreForType(type: string): number {
            const m: Record<string, number> = {
              "role": 10,
              "attr-id": 12,
              "attr-data-testid": 13,
              "attr-data-test": 14,
              "attr-data-label": 15,
              "shadow-chain": 16,  // High priority for Shadow DOM locators
              "shadow-chain-attr": 17,  // Shadow DOM with attributes
              "attr": 18,
              "text": 20,
              "css-has-text": 25,
              "class": 30,
              "ancestor-attr": 35,
              "ancestor-text": 38,
              "sibling-attr": 40,
              "sibling-text": 45,
              "rel-ancestor-attr": 52,
              "rel-ancestor-text": 55,
              "tag": 70,
              "nth": 90,
              "absolute": 110,
              "fallback": 200
            };
            return m[type] ?? 80;
          }

          // ----------------- Main generator -----------------
          function generate(targetEl: Element, opts: GenerateOptions = {}): SelectorResult[] {
            if (!(targetEl instanceof Element)) throw new Error("targetEl must be an Element");

            const maxDepth = opts.maxDepth ?? DEFAULT_MAX_DEPTH;
            const requireVisible = opts.requireVisible ?? DEFAULT_VISIBLE_REQUIRED;
            const maxResults = opts.maxResults ?? DEFAULT_MAX_RESULTS;

            const candidates: { type: string; locator: string; reason?: string }[] = [];

            // 1) Element-level candidates
            candidates.push(...buildElementLevel(targetEl));

            // 2) sibling relational
            candidates.push(...buildSiblingRelational(targetEl));

            // 3) ancestor relational
            candidates.push(...buildAncestorRelational(targetEl, maxDepth));

            // 4) shadow chain candidates
            candidates.push(...buildShadowChain(targetEl, maxDepth));

            // 5) absolute chain fallback
            const abs = buildAbsoluteChain(targetEl, maxDepth);
            if (abs) candidates.push({ type: "absolute", locator: abs, reason: "absolute chain fallback" });

            // 6) dedupe candidate.locator preserving first occurrence
            const seen = new Set<string>();
            const deduped = candidates.filter(c => {
              if (!c.locator) return false;
              if (seen.has(c.locator)) return false;
              seen.add(c.locator);
              return true;
            });

            // 7) verify uniqueness & visibility; collect scored results
            const results: SelectorResult[] = [];
            for (const c of deduped) {
              try {
                if (isUniqueForTarget(c.locator, targetEl, requireVisible)) {
                  results.push({ type: c.type, locator: c.locator, score: scoreForType(c.type), reason: c.reason });
                }
              } catch { }
              if (results.length >= maxResults) break;
            }

            // 8) If not enough results, produce parent-chain progressive fallbacks (unique by construction attempts)
            if (results.length < Math.min(4, maxResults)) {
              // Build progressive parent chains starting from nearest parent up to maxDepth
              let chainParts: string[] = [`css=${buildSimpleElementSelector(targetEl)}`];
              let cur: Element | null = targetEl;
              let depth = 0;
              while (cur && depth < maxDepth && results.length < Math.min(4, maxResults)) {
                const parent = (cur.getRootNode() instanceof ShadowRoot) ? (cur.getRootNode() as ShadowRoot).host as Element : cur.parentElement;
                if (!parent) break;
                const parentSel = `css=${buildSimpleElementSelector(parent)}`;
                chainParts.push(parentSel);
                // create locator candidate with parent chain (parent closest to child first)
                const chain = chainParts.slice().reverse().join(" >> ");
                // try both "chain >> css=childTag" and "chain" forms
                if (isUniqueForTarget(chain, targetEl, requireVisible)) {
                  results.push({ type: "fallback", locator: chain, score: scoreForType("fallback"), reason: "parent chain fallback" });
                } else {
                  const childTag = targetEl.tagName.toLowerCase();
                  const chain2 = `${chain} >> css=${childTag}`;
                  if (isUniqueForTarget(chain2, targetEl, requireVisible)) {
                    results.push({ type: "fallback", locator: chain2, score: scoreForType("fallback"), reason: "parent chain fallback with child" });
                  }
                }
                cur = parent;
                depth++;
              }
            }

            // 9) Final fallback: ensure at least one locator (if no unique found, return empty array - safer)
            // We intentionally return [] if nothing unique (so runner fails fast)
            if (results.length === 0) return [];

            // sort results best-first by score then reason length (smaller reason length for tie-break)
            results.sort((a, b) => a.score - b.score || ((a.reason || "").length - (b.reason || "").length));

            // limit to requested maxResults
            return results.slice(0, maxResults);
          }

          return { generate };
        })();





        // Usage:
        // const el = deepElementFromPointNew(x, y);
        const base = deepElementFromPointWithoutRecurssion(x, y);
        let el = resolveDeepElement(base, x, y);
        console.log("Initial element:", el);
        el = promoteToActionable(el);
        console.log("Final element:", el);
        console.log('Is inside shadow DOM:', isInsideShadowDom(el));
        // Get element at coordinates
        const found = deepElementFromPoint(document, x, y);



        // console.log('Found element at coordinates:', found);
        console.log('Coordinates:', x, y);

        if (!found || !found.element) {
          return { saved: false, error: "No element found at coordinates." };
        }

        const element = found.element;
        const element1 = el;
        const iframeChain = found.frameChain || [];
        // const iframeChain = [];

        // Always use SelectorEngineV3 for both normal and shadow DOM elements
        const locatorsAll = SelectorEngineV3.generate(el, {
          maxDepth: 10,
          requireVisible: true,
          maxResults: 15  // Get more candidates for better selection
        });
        console.log('All locators by SelectorEngineV3:', locatorsAll);
        // Get legacy locators as additional fallback options
        const legacyLocators = getLocatorsInfoFromDom(element, iframeChain);
        console.log('Legacy locators:', legacyLocators.locators);

        // Merge with priority: SelectorEngineV3 first, then unique legacy locators
        const existingLocatorStrings = new Set(locatorsAll.map(l => l.locator));
        const uniqueLegacyLocators = legacyLocators.locators.filter(
          l => !existingLocatorStrings.has(l.locator)
        );


        // Build comprehensive locator data
        const data = {
          locatorName: getLocatorName(element),
          locators: [...locatorsAll, ...uniqueLegacyLocators],
          isFromIframe: iframeChain.length > 0,
          iframeSource: iframeChain.length > 0 ? iframeChain[iframeChain.length - 1].src : 'main-document',
          iframeId: iframeChain.length > 0 ? iframeChain[iframeChain.length - 1].id : null,
          iframeSrc: iframeChain.length > 0 ? iframeChain[iframeChain.length - 1].src : null,
          iframeName: iframeChain.length > 0 ? iframeChain[iframeChain.length - 1].name : null,
          isInShadowDom: isInsideShadowDom(element1)
        };
        console.log('Locator data aaaaaaa:', data);
        // Get element information
        // const rect = element.getBoundingClientRect();
        let rect = getAbsoluteRect(element, iframeChain);
        const rectnew = getAbsoluteRect(el, []);
        console.log('Element rect:', rect, rectnew);
        rect = rectnew;
        const tagName = element.tagName.toLowerCase();
        const textContent = element.textContent?.trim().substring(0, 100) || '';

        // Remove existing highlights
        document.querySelectorAll('.highlight-box, .info-box').forEach(el => el.remove());

        // Create highlight box
        const highlight = document.createElement('div');
        highlight.className = 'highlight-box';
        Object.assign(highlight.style, {
          position: 'absolute',
          border: '2px solid #0078ff',
          borderRadius: '6px',
          boxShadow: '0 0 10px rgba(0, 120, 255, 0.5)',
          pointerEvents: 'none',
          zIndex: '10000',
          top: `${window.scrollY + rect.top - 4}px`,
          left: `${window.scrollX + rect.left - 4}px`,
          width: `${rect.width + 8}px`,
          height: `${rect.height + 8}px`,
          transition: 'all 0.2s ease'
        });
        document.body.appendChild(highlight);

        // Create info box
        const infoBox = document.createElement('div');
        infoBox.className = 'info-box';
        Object.assign(infoBox.style, {
          position: 'absolute',
          background: '#ffffff',
          border: '1px solid #ccc',
          borderRadius: '8px',
          boxShadow: '0 4px 12px rgba(0,0,0,0.15)',
          padding: '12px 14px',
          zIndex: '10001',
          fontFamily: 'Segoe UI, Roboto, sans-serif',
          fontSize: '13px',
          color: '#333',
          minWidth: '250px',
          maxWidth: '400px',
          top: `${window.scrollY + rect.bottom + 10}px`,
          left: `${window.scrollX + rect.left}px`,
          transition: 'opacity 0.3s ease'
        });

        // Add element information to info box
        const elementTitle = document.createElement('div');
        elementTitle.textContent = `Element: ${tagName.toUpperCase()}`;
        Object.assign(elementTitle.style, {
          fontWeight: 'bold',
          marginBottom: '8px',
          color: '#0078ff'
        });
        infoBox.appendChild(elementTitle);

        // Add text content if available
        const textDiv = document.createElement('div');
        if (textContent) {
          textDiv.innerHTML = `<strong>Text:</strong> ${textContent}`;
          Object.assign(textDiv.style, { marginBottom: '8px' });
        }
        textDiv.innerHTML = `<input type='text' id='locatorName' style='width:50%;border:1px solid #272626ff;borderRadius:4px;padding:2px 4px;' placeholder='Enter locator name'/>`
        infoBox.appendChild(textDiv);

        // Add locators
        const locatorsTitle = document.createElement('div');
        locatorsTitle.textContent = 'Locators:';
        Object.assign(locatorsTitle.style, {
          fontWeight: 'bold',
          marginBottom: '6px',
          marginTop: '8px'
        });
        infoBox.appendChild(locatorsTitle);
        if (data.locators) {
          data.locators.forEach(locator => {
            console.log('Locator:', locator);
            const locatorDiv = document.createElement('div');
            locatorDiv.innerHTML = `<strong>${locator.type}:</strong> <code style="background: #f5f5f5; padding: 2px 4px; border-radius: 3px; font-size: 12px;">${locator.locator}</code>`;
            Object.assign(locatorDiv.style, {
              marginBottom: '4px',
              wordBreak: 'break-all'
            });
            infoBox.appendChild(locatorDiv);
          });
        }

        // Add close button
        const closeButton = document.createElement('button');
        closeButton.textContent = '✕ Close';
        Object.assign(closeButton.style, {
          position: 'absolute',
          top: '8px',
          right: '8px',
          background: '#f0f0f0',
          border: '1px solid #ccc',
          borderRadius: '4px',
          padding: '4px 8px',
          fontSize: '12px',
          cursor: 'pointer',
          color: '#666',
          zIndex: '10002'
        });
        const saveButton = document.createElement('button');
        saveButton.textContent = '✅ Save';
        Object.assign(saveButton.style, {
          position: 'absolute',
          top: '50px',
          right: '8px',
          background: '#f0f0f0',
          border: '1px solid #ccc',
          borderRadius: '4px',
          padding: '4px 8px',
          fontSize: '12px',
          cursor: 'pointer',
          color: '#666',
          zIndex: '10002'
        });


        infoBox.appendChild(closeButton);
        infoBox.appendChild(saveButton);
        document.body.appendChild(infoBox);

        // Function to create duplicate confirmation modal
        function createDuplicateModal(message: string, onReplace: () => void, onRename: () => void, onCancel: () => void) {
          // Remove any existing modal
          document.querySelectorAll('.duplicate-modal').forEach(el => el.remove());

          // Create modal overlay
          const modalOverlay = document.createElement('div');
          modalOverlay.className = 'duplicate-modal';
          Object.assign(modalOverlay.style, {
            position: 'fixed',
            top: '0',
            left: '0',
            width: '100%',
            height: '100%',
            backgroundColor: 'rgba(0, 0, 0, 0.5)',
            zIndex: '20000',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center'
          });

          // Create modal content
          const modal = document.createElement('div');
          Object.assign(modal.style, {
            background: '#ffffff',
            borderRadius: '8px',
            padding: '20px',
            minWidth: '400px',
            maxWidth: '500px',
            boxShadow: '0 8px 32px rgba(0, 0, 0, 0.3)',
            fontFamily: 'Segoe UI, Roboto, sans-serif'
          });

          // Modal title
          const title = document.createElement('h3');
          title.textContent = 'Duplicate Locator Name';
          Object.assign(title.style, {
            margin: '0 0 15px 0',
            color: '#d73527',
            fontSize: '18px',
            fontWeight: 'bold'
          });
          modal.appendChild(title);

          // Modal message
          const messageDiv = document.createElement('div');
          messageDiv.textContent = message;
          Object.assign(messageDiv.style, {
            marginBottom: '20px',
            color: '#333',
            fontSize: '14px',
            lineHeight: '1.5'
          });
          modal.appendChild(messageDiv);

          // New name input section
          const inputSection = document.createElement('div');
          Object.assign(inputSection.style, {
            marginBottom: '20px',
            padding: '15px',
            backgroundColor: '#f8f9fa',
            borderRadius: '6px',
            border: '1px solid #e9ecef'
          });

          const inputLabel = document.createElement('label');
          inputLabel.textContent = 'Enter a new locator name:';
          Object.assign(inputLabel.style, {
            display: 'block',
            marginBottom: '8px',
            fontWeight: 'bold',
            color: '#495057',
            fontSize: '13px'
          });
          inputSection.appendChild(inputLabel);

          const newNameInput = document.createElement('input');
          newNameInput.type = 'text';
          newNameInput.placeholder = 'Enter new locator name';
          newNameInput.value = (document.getElementById('locatorName') as HTMLInputElement)?.value || '';
          newNameInput.id = 'renameInputSection';
          Object.assign(newNameInput.style, {
            width: '100%',
            padding: '8px 12px',
            border: '1px solid #ced4da',
            borderRadius: '4px',
            fontSize: '14px',
            boxSizing: 'border-box'
          });
          inputSection.appendChild(newNameInput);

          modal.appendChild(inputSection);

          // Button container
          const buttonContainer = document.createElement('div');
          Object.assign(buttonContainer.style, {
            display: 'flex',
            gap: '10px',
            justifyContent: 'flex-end',
            flexWrap: 'wrap'
          });

          // Replace button
          const replaceBtn = document.createElement('button');
          replaceBtn.textContent = '🔄 Replace Existing';
          Object.assign(replaceBtn.style, {
            padding: '10px 16px',
            backgroundColor: '#dc3545',
            color: 'white',
            border: 'none',
            borderRadius: '4px',
            cursor: 'pointer',
            fontSize: '13px',
            fontWeight: 'bold'
          });

          replaceBtn.onmouseover = () => replaceBtn.style.backgroundColor = '#c82333';
          replaceBtn.onmouseout = () => replaceBtn.style.backgroundColor = '#dc3545';

          replaceBtn.onclick = () => {
            document.querySelectorAll('.duplicate-modal').forEach(el => el.remove());
            onReplace();
          };

          // Save with new name button
          const renameBtn = document.createElement('button');
          renameBtn.textContent = '✅ Save with New Name';
          Object.assign(renameBtn.style, {
            padding: '10px 16px',
            backgroundColor: '#28a745',
            color: 'white',
            border: 'none',
            borderRadius: '4px',
            cursor: 'pointer',
            fontSize: '13px',
            fontWeight: 'bold'
          });

          renameBtn.onmouseover = () => renameBtn.style.backgroundColor = '#218838';
          renameBtn.onmouseout = () => renameBtn.style.backgroundColor = '#28a745';

          renameBtn.onclick = () => {
            const newName = newNameInput.value.trim();
            if (!newName) {
              newNameInput.style.borderColor = '#dc3545';
              newNameInput.focus();
              return;
            }
            // Update the original input
            const originalInput = document.getElementById('locatorName') as HTMLInputElement;
            if (originalInput) originalInput.value = newName;

            document.querySelectorAll('.duplicate-modal').forEach(el => el.remove());
            onRename();
          };

          // Cancel button
          const cancelBtn = document.createElement('button');
          cancelBtn.textContent = '❌ Cancel';
          Object.assign(cancelBtn.style, {
            padding: '10px 16px',
            backgroundColor: '#6c757d',
            color: 'white',
            border: 'none',
            borderRadius: '4px',
            cursor: 'pointer',
            fontSize: '13px'
          });

          cancelBtn.onmouseover = () => cancelBtn.style.backgroundColor = '#5a6268';
          cancelBtn.onmouseout = () => cancelBtn.style.backgroundColor = '#6c757d';

          cancelBtn.onclick = () => {
            document.querySelectorAll('.duplicate-modal').forEach(el => el.remove());
            onCancel();
          };

          buttonContainer.appendChild(replaceBtn);
          buttonContainer.appendChild(renameBtn);
          buttonContainer.appendChild(cancelBtn);
          modal.appendChild(buttonContainer);

          modalOverlay.appendChild(modal);
          document.body.appendChild(modalOverlay);

          // Focus on input
          setTimeout(() => newNameInput.focus(), 100);

          // Handle Enter key
          newNameInput.onkeydown = (e) => {
            if (e.key === 'Enter') {
              renameBtn.click();
            } else if (e.key === 'Escape') {
              cancelBtn.click();
            }
          };

          // Close on overlay click
          modalOverlay.onclick = (e) => {
            if (e.target === modalOverlay) {
              cancelBtn.click();
            }
          };
        }

        return new Promise((resolve) => {
          saveButton.addEventListener('click', async () => {
            const locatorNameInput = document.getElementById('locatorName') as HTMLInputElement;
            const locatorName = locatorNameInput ? locatorNameInput.value : '';
            if (!locatorName.trim()) {
              alert('Please enter a locator name');
              return;
            }
            data.locatorName = locatorName;
            try {
              // Call the exposed backend function
              const result = await (window as any).saveLocator(data);

              if (result.success) {
                alert('✅ ' + result.message);
                resolve({ saved: true, data: data });
                document.querySelectorAll('.highlight-box, .info-box').forEach(el => el.remove());
              }
              else if (result.isDuplicate) {
                createDuplicateModal(
                  result.message,
                  // On Replace
                  async () => {
                    try {
                      const replaceResult = await (window as any).saveLocator(data, true);
                      if (replaceResult.success) {
                        // Show success message
                        const successDiv = document.createElement('div');
                        successDiv.textContent = '✅ Locator replaced successfully!';
                        Object.assign(successDiv.style, {
                          position: 'fixed',
                          top: '20px',
                          right: '20px',
                          backgroundColor: '#28a745',
                          color: 'white',
                          padding: '12px 16px',
                          borderRadius: '6px',
                          fontSize: '14px',
                          fontWeight: 'bold',
                          zIndex: '25000',
                          boxShadow: '0 4px 12px rgba(0,0,0,0.3)'
                        });
                        document.body.appendChild(successDiv);
                        setTimeout(() => successDiv.remove(), 3000);

                        resolve({ saved: true, data: data });
                        document.querySelectorAll('.highlight-box, .info-box').forEach(el => el.remove());
                      } else {
                        alert('❌ ' + replaceResult.message);
                        resolve({ saved: false, error: replaceResult.message });
                      }
                    } catch (error) {
                      alert('❌ Error replacing locator: ' + error.message);
                      resolve({ saved: false, error: error.message });
                    }
                  },
                  // On Rename (save with new name)
                  () => {
                    // Trigger save again with the updated name
                    saveButton.click();
                  },
                  // On Cancel
                  () => {
                    // Just do nothing, keep the modal open
                  }
                );
              }
              else {
                alert('❌ ' + result.message);
                resolve({ saved: false, error: result.message });
                document.querySelectorAll('.highlight-box, .info-box').forEach(el => el.remove());
              }
            } catch (error) {
              alert('❌ Error: ' + error.message);
              resolve({ saved: false, error: error.message });
              document.querySelectorAll('.highlight-box, .info-box').forEach(el => el.remove());
            }
          });

          closeButton.addEventListener('click', () => {
            document.querySelectorAll('.highlight-box, .info-box').forEach(el => el.remove());
            resolve({ saved: false, cancelled: true, message: "User cancelled" });
          });
        });
      }, { x, y });
      console.log("Highlight result:", JSON.stringify(result));
      return result || { saved: false, message: "Failed to highlight element" };
    } catch (error) {
      console.error('Error highlighting element:', error);
      return { saved: false, error: error.message };
    }
  }
}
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
    const { url = 'https://qe3.bajajfinservhealth.in', width = 1280, height = 800, context = "" } = sessionDto || {};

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
        if(await renameLocator.isVisible().catch(() => false))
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

        // Get element at coordinates
        const found = deepElementFromPoint(document, x, y);
        console.log('Found element at coordinates:', found);
        console.log('Coordinates:', x, y);

        if (!found || !found.element) {
          return { saved: false, error: "No element found at coordinates." };
        }

        const element = found.element;
        const iframeChain = found.frameChain || [];

        const data = getLocatorsInfoFromDom(element, iframeChain);
        // Get element information
        // const rect = element.getBoundingClientRect();
        const rect = getAbsoluteRect(element, iframeChain);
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
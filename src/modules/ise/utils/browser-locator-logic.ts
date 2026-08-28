/**
 * Browser Locator Logic v3.0
 * 
 * Robust locator generation for Playwright with support for:
 * - Regular DOM elements
 * - Shadow DOM (open and closed) - automatically pierced by Playwright
 * - Synthetic Shadow DOM (Salesforce LWC)
 * - iFrames (same-origin)
 * - Salesforce Lightning Web Components
 * 
 * Playwright Philosophy:
 * Prioritizes user-facing, accessibility-first locators that are resilient to DOM changes:
 * 1. page.getByRole() - Uses ARIA roles (explicit & implicit), tests accessibility
 * 2. page.getByText() - Visible text content users see
 * 3. page.getByLabel() - Form labels users read
 * 4. page.getByPlaceholder() - Input placeholders
 * 5. page.getByTestId() - Explicit test contracts
 * 6. CSS/XPath - Fallbacks for special cases
 * 
 * All locators automatically work across regular DOM, Shadow DOM, and iframes.
 * 
 * Features:
 * - 6-15+ robust Playwright-compatible locators
 * - Priority-based sorting (most robust first)
 * - Unique attribute detection (no duplicate attributes across locators)
 * - Duplicate name handling with replace/rename options
 * - Checkbox selection for locators
 * - Custom locator input
 */

import { Page } from "playwright";

// ============================================================================
// TYPE DEFINITIONS
// ============================================================================

interface LocatorEntry {
  id: string;
  type: string;      // The locator type (testId, role, css, xpath, etc.)
  locator: string;   // The actual locator value
  displayValue: string;  // Human-readable display
  priority: number;  // Higher = better (100 = best)
  usedAttributes: string[];  // Which attributes this locator uses
  isCustom?: boolean;
  selected: boolean;
  isUnique?: boolean; // Whether this locator is unique in the DOM
  isPlaywrightCompatible?: boolean; // Whether this can be used directly with page.locator()
}

interface locatorDetails {
  locatorName: string;
  locators: Array<{ type: string; locator: string }>;
  isFromIframe: boolean;
  iframeSource: string;
  iframeId: string | null;
  iframeSrc: string | null;
  iframeName?: string | null;
  fingerprint?: {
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
  };
}

interface LocatorData {
  locatorName: string;
  locators: Array<{ type: string; locator: string }>;
  isFromIframe: boolean;
  iframeSource: string;
  iframeId: string | null;
  iframeSrc: string | null;
  iframeName?: string | null;
  fingerprint?: {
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
  };
}

interface UILocatorData {
  tagName: string;
  attributes: Record<string, string>;
  isInShadowDom: boolean;
  isInIframe: boolean;
  iframeSrc: string | null;
  iframeId: string | null;
  iframeName: string | null;
  isLWC: boolean;
  lwcComponent?: string;
}

interface SaveResult {
  success: boolean;
  message: string;
  isDuplicate?: boolean;
}

interface LocatorSaveResult {
  saved: boolean;
  error?: string;
  cancelled?: boolean;
  data?: LocatorData;
  message?: string;
}

interface BrowserLocatorParams {
  x: number;
  y: number;
  isRightClick?: boolean;
}

// ============================================================================
// CONSTANTS - Unstable attributes to avoid
// ============================================================================

const UNSTABLE_ATTRIBUTES = new Set([
  'class', 'style', 'ng-reflect-', 'data-reactid', '_ngcontent', '_nghost',
  'data-v-', 'data-gtm', 'data-analytics', 'data-tracking',
  'data-aura-class', 'data-aura-rendered-by', 'data-aura-rendered', 'data-rendering-service-uid',
  'aura-', 'lwc-', 'data-key', 'data-record-id', 'data-target-selection-name',
  'onclick', 'onmouseover', 'onmouseout', 'onfocus', 'onblur'
]);

const STABLE_ATTRIBUTES = [
  'data-testid', 'data-test-id', 'data-test', 'data-cy', 'data-qa',
  'data-automation-id', 'data-id', 'data-name', 'data-label', 'data-value',
  'aria-label', 'aria-labelledby', 'aria-describedby', 'aria-controls',
  'name', 'id', 'title', 'alt', 'placeholder', 'href', 'type', 'role',
  'for', 'value', 'src'
];

// Salesforce LWC specific attributes
const LWC_STABLE_ATTRIBUTES = [
  'data-target-selection-name', 'data-refid', 'data-field-id', 'data-component-id',
  'data-record-id', 'data-sobject-type', 'lightning-', 'c-'
];

// Cache for DOM elements to avoid repeated expensive traversals
let domElementsCache: Element[] | null = null;
let domElementsCacheTimestamp = 0;
const CACHE_TTL = 1000; // Cache valid for 1 second

// ============================================================================
// ELEMENT DISCOVERY & NORMALIZATION
// ============================================================================

// Already handled by resolveElementContext and normalizeTarget above



// ============================================================================
// OLD FUNCTIONS REMOVED - Now using simplified generation logic
// ============================================================================


// ============================================================================
// LOCATOR GENERATION - Playwright Optimized with Single Entry Point
// ============================================================================

interface ElementContext {
  element: Element | null;
  isFromIframe: boolean;
  iframeElement: HTMLIFrameElement | null;
  shadowHost: Element | null; // Host element if target is inside shadow DOM
}

interface LocatorCandidate {
  type: string;
  locator: string;
  score?: number;
}

/**
 * Main entry point for locator generation
 * Generates Playwright-compatible locators from clicked coordinates
 * Handles Shadow DOM, LWC components, and nested custom elements
 */
async function generatePlaywrightLocatorsFromPoint(x: number, y: number, maxDepth: number = 7): Promise<LocatorData | null> {
  /**
   * Recursively find the actual interactive element at coordinates
   * Penetrates Shadow DOM boundaries
   */
  function findActualElement(x: number, y: number): Element | null {
    let el = document.elementFromPoint(x, y);
    if (!el) return null;

    // First, check if we landed on a non-interactive element and traverse UP
    const nonInteractiveTags = new Set(['div', 'span', 'svg', 'path', 'g', 'i', 'img', 'label', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'p']);
    if (nonInteractiveTags.has(el.tagName.toLowerCase())) {
      const interactiveParent = el.closest('button, a[href], input, textarea, select, [role="button"], [role="link"], [onclick], [contenteditable="true"]');
      if (interactiveParent) {
        console.log(`✅ Traversed up from <${el.tagName.toLowerCase()}> to interactive parent <${interactiveParent.tagName.toLowerCase()}>`);
        el = interactiveParent;
      }
    }

    // Keep drilling down through shadow roots until we find the real interactive element
    const visited = new Set<Element>();
    while (el && !visited.has(el)) {
      visited.add(el);
      
      // Check if this is a shadow host (custom element with shadow root)
      const shadowRoot = (el as any).shadowRoot;
      if (shadowRoot) {
        // Look inside shadow root for element at same coordinates
        const innerEl = shadowRoot.elementFromPoint(x, y);
        if (innerEl && innerEl !== el) {
          // Check if this inner element is also non-interactive
          if (nonInteractiveTags.has(innerEl.tagName.toLowerCase())) {
            const innerInteractive = innerEl.closest('button, a[href], input, textarea, select, [role="button"], [role="link"], [onclick], [contenteditable="true"]');
            if (innerInteractive) {
              el = innerInteractive;
              continue;
            }
          }
          el = innerEl;
          continue;
        }
      }

      // Check if this is a custom element that might contain an interactive child
      const tagName = el.tagName.toLowerCase();
      if (tagName.includes('-') || tagName.startsWith('lightning-')) {
        // Look for interactive element inside
        const interactive = el.querySelector('input, textarea, select, button, a[href], [contenteditable="true"]');
        if (interactive) {
          el = interactive;
          continue;
        }
      }

      // No more drilling possible
      break;
    }

    return el;
  }

  /**
   * Build shadow DOM path from element to document root
   * Returns array of {element, shadowHost} pairs
   */
  function buildShadowPath(el: Element): Array<{ element: Element; shadowHost: Element | null }> {
    const path: Array<{ element: Element; shadowHost: Element | null }> = [];
    let current: Element | null = el;
    
    while (current) {
      // Check if current element is inside a shadow root
      const root = (current as any).getRootNode?.();
      if (root && root !== document && (root as any).host) {
        const shadowHost = (root as any).host;
        path.unshift({ element: current, shadowHost: shadowHost });
        current = shadowHost;
      } else {
        path.unshift({ element: current, shadowHost: null });
        current = current.parentElement;
      }
    }
    
    return path;
  }

  function getUniqueAttributes(el: Element | null): Array<{ attr: string; value: string; combineOnly?: boolean }> {
    const attrs: Array<{ attr: string; value: string; combineOnly?: boolean }> = [];
    if (!el) return attrs;
    
    // Prioritize stable, semantic attributes (LWC-optimized)
    const candidateAttrs = [
      { name: 'data-target-selection-name', combineOnly: false },  // ✅ Salesforce unique ID (highest priority)
      { name: 'data-label', combineOnly: false },        // ✅ Salesforce menu item label - VERY STABLE
      { name: 'data-testid', combineOnly: false },       // ✅ Test automation attributes
      { name: 'data-test', combineOnly: false },         // ✅ Test automation attributes
      { name: 'test-id', combineOnly: false },           // ✅ Test automation attributes
      { name: 'data-aura-class', combineOnly: false },   // ✅ Component type (e.g., forceOutputLookup) - VERY specific
      { name: 'name', combineOnly: false },              // ✅ Form field names
      { name: 'placeholder', combineOnly: false },       // ✅ Very stable for inputs
      { name: 'aria-label', combineOnly: false },        // ✅ Accessibility label
      { name: 'id', combineOnly: false },                // ✅ ID (if not dynamic)
      { name: 'part', combineOnly: false },              // ✅ LWC part attribute
      { name: 'aria-describedby', combineOnly: false },  // ✅ Accessibility
      { name: 'class', combineOnly: false },             // ✅ Component-specific classes (filtered below)
      { name: 'data-refid', combineOnly: true },         // ⚠️ Generic structural marker - MUST combine with parent
      { name: 'data-special-link', combineOnly: true },  // ⚠️ Generic marker - MUST combine with parent
      { name: 'data-navigable', combineOnly: true },     // ⚠️ Generic marker - MUST combine with parent
      { name: 'title', combineOnly: false },             // ⚠️ May contain dynamic record IDs
      { name: 'href', combineOnly: false },              // ⚠️ May contain dynamic record IDs
      { name: 'aria-haspopup', combineOnly: true },      // ⚠️ Must combine - state attribute
      { name: 'aria-expanded', combineOnly: true },      // ⚠️ Must combine - state attribute
      { name: 'role', combineOnly: true },               // ⚠️ Must combine - not unique alone
      { name: 'type', combineOnly: true }                // ⚠️ Must combine - not unique alone
    ];
    
    candidateAttrs.forEach(({ name: attr, combineOnly }) => {
      if (el.hasAttribute(attr)) {
        const value = el.getAttribute(attr);
        if (value) {
          // Skip dynamic/unstable values
          if (attr === 'id' && /\d{2,}/.test(value)) return; // Skip dynamic IDs like input-80
          if (attr === 'class' && value.includes('lwc-')) return; // Skip LWC internal classes
          if (value.includes('lwc-') && attr !== 'part') return; // Skip LWC internal attributes
          if (attr === 'href' && (value === 'javascript:void(0);' || value === '#')) return; // Skip placeholder hrefs
          
          // Skip Salesforce record IDs (15-18 chars alphanumeric like 5007100000J851NAAR)
          const hasSalesforceId = /[a-zA-Z0-9]{15,18}/.test(value);
          if (hasSalesforceId && (attr === 'title' || attr === 'href')) {
            // Skip if title/href contains what looks like a Salesforce record ID
            return;
          }
          
          attrs.push({ attr, value, combineOnly });
        }
      }
    });
    return attrs;
  }

  function isUniqueSelector(selector: string, context: Document | Element = document): boolean {
    try {
      return context.querySelectorAll(selector).length === 1;
    } catch {
      return false;
    }
  }

  function escapeCssValue(val: string): string {
    return val.replace(/"/g, '\\"').replace(/\./g, '\\.');
  }

  function getElementText(el: Element | null): string {
    if (!el) return '';
    
    // Get direct text content (not including descendants)
    const text = (el.textContent || '').trim();
    
    // Limit text length for selector purposes
    if (text.length > 50) {
      return text.substring(0, 47) + '...';
    }
    
    return text;
  }

  function buildSelectorsFromAttributes(el: Element | null): string[] {
    if (!el) return [];
    const uniqueAttrs = getUniqueAttributes(el);
    const selectors: string[] = [];
    const tag = el.tagName.toLowerCase();
    
    // PRIORITY 1: Always add data-testid selector first if it exists
    const testId = el.getAttribute('data-testid') || el.getAttribute('data-test-id') || el.getAttribute('data-test');
    if (testId) {
      selectors.push(`${tag}[data-testid="${testId}"]`);
      selectors.push(`[data-testid="${testId}"]`);
      console.log(`✅ Added data-testid CSS selector: ${tag}[data-testid="${testId}"]`);
    }
    
    // For buttons and links, try text content first (very stable)
    if ((tag === 'button' || tag === 'a') && el.textContent) {
      const text = getElementText(el);
      if (text && text.length > 0 && text.length <= 50) {
        // Text-based selector (highly stable for buttons/links)
        selectors.push(`${tag}:has-text("${text}")`);
        // Also generate with parent context
        const parent = el.parentElement;
        if (parent) {
          const parentTag = parent.tagName.toLowerCase();
          selectors.push(`${parentTag} > ${tag}:has-text("${text}")`);
        }
      }
    }
    
    // Generate multiple variations for each attribute
    uniqueAttrs.forEach(({ attr, value, combineOnly }) => {
      if (!value) return;
      
      // Skip single-attribute selectors for role/type (not unique enough)
      if (combineOnly) return;
      
      // Skip generic aria-labels that are not unique
      if (attr === 'aria-label') {
        const genericLabels = ['card', 'item', 'link', 'button', 'test', 'package card', 'labs test or package card', 'menu', 'navigation'];
        const isGeneric = genericLabels.some(generic => 
          value.toLowerCase().includes(generic) && value.length < 50
        );
        if (isGeneric) return; // Skip this generic aria-label
      }
      
      if (attr === 'class') {
        // Use only first meaningful class
        // Filter out generic/utility classes and overly common names
        const genericClassNames = new Set([
          'input', 'button', 'form', 'field', 'container', 'wrapper', 
          'content', 'item', 'element', 'component', 'widget', 'control',
          'box', 'panel', 'section', 'area', 'region', 'group', 'wide'
        ]);
        
        // Filter out framework-generated classes (MUI, Ant Design, CSS-in-JS)
        const cssInJsPatterns = [
          /^[a-z]-css-[a-z0-9]+$/i,      // e-css-16ax7j8
          /^css-[a-z0-9]+$/i,            // css-16ax7j8
          /^[a-z]{1,3}-[a-z0-9]{6,}$/i,  // sc-abc123, jsx-def456
          /^Mui[A-Z][a-zA-Z]*-[a-z]+$/,  // MuiButtonBase-root, MuiButton-text
          /^makeStyles-/,                // makeStyles-root-1
          /^jss[0-9]+$/                  // jss1, jss2
        ];
        
        // Prioritize component-specific class patterns (Salesforce/LWC/Custom)
        const isComponentSpecific = (className: string): boolean => {
          // Skip if matches CSS-in-JS patterns
          if (cssInJsPatterns.some(pattern => pattern.test(className))) {
            return false;
          }
          return /^force[A-Z]/.test(className) ||      // forceOutputLookup, forceActionLink
                 /^lightning-/.test(className) ||      // lightning-input, lightning-button
                 /^Mui[A-Z][a-zA-Z]*$/.test(className) && !/^Mui[A-Z][a-zA-Z]*-/.test(className) ||  // MuiButton (but not MuiButton-root)
                 /^ant-/.test(className) ||            // ant-btn, ant-input, etc.
                 /Link$/.test(className) ||            // outputLookupLink, actionLink
                 /^c-[a-z]/.test(className) ||         // c-custom-search
                 /Output/.test(className) ||           // forceOutputLookup
                 /Action/.test(className) ||           // forceActionLink
                 /^btn-/.test(className) ||            // btn-primary, btn-success
                 /^custom-/.test(className);           // custom-button, custom-input
        };
        
        const classes = value.split(' ').filter(c => 
          c && 
          !c.startsWith('slds-') && 
          !c.includes('lwc-') &&
          !c.startsWith('uiInput') &&
          !genericClassNames.has(c.toLowerCase()) &&  // Filter generic names
          c.length > 2 &&
          !/^[a-z]\d+$/.test(c) && // Filter generated classes like a1, b2, etc.
          !/^[a-z]+-\d+:\d+$/.test(c) && // Filter dynamic classes like outputLookupLink-5007100000J851NAAR-2155:0
          !/^[a-z]-css-[a-z0-9]+$/i.test(c) && // Filter CSS-in-JS classes like e-css-16ax7j8
          !/^css-[a-z0-9]+$/i.test(c) && // Filter CSS module classes like css-16ax7j8
          !/^[a-z]{1,3}-[a-z0-9]{6,}$/i.test(c) // Filter generated classes like sc-bczRLJ, jsx-123456
        );
        
        // Sort to prioritize component-specific classes
        classes.sort((a, b) => {
          const aSpecific = isComponentSpecific(a);
          const bSpecific = isComponentSpecific(b);
          if (aSpecific && !bSpecific) return -1;
          if (!aSpecific && bSpecific) return 1;
          return 0;
        });
        
        if (classes.length > 0) {
          // Add first component-specific class
          const selector = `${tag}.${escapeCssValue(classes[0])}`;
          selectors.push(selector);
          
          // If we have multiple component-specific classes, combine them for more specificity
          if (classes.length > 1 && isComponentSpecific(classes[1])) {
            selectors.push(`${tag}.${escapeCssValue(classes[0])}.${escapeCssValue(classes[1])}`);
          }
          
          // Add with parent context for better uniqueness
          const parent = el.parentElement;
          if (parent) {
            const parentTag = parent.tagName.toLowerCase();
            const parentClasses = parent.className ? parent.className.split(' ').filter(c => 
              c && isComponentSpecific(c)
            ) : [];
            
            if (parentClasses.length > 0) {
              // Parent with class + child with class
              selectors.push(`${parentTag}.${escapeCssValue(parentClasses[0])} > ${tag}.${escapeCssValue(classes[0])}`);
            } else {
              // Just parent tag + child with class
              selectors.push(`${parentTag} > ${tag}.${escapeCssValue(classes[0])}`);
            }
          }
        }
      } else if (attr === 'part') {
        // Part attribute is crucial for LWC - always include
        selectors.push(`${tag}[part="${escapeCssValue(value)}"]`);
        selectors.push(`[part="${escapeCssValue(value)}"]`); // Without tag
      } else {
        // Generate both with and without tag
        selectors.push(`${tag}[${attr}="${escapeCssValue(value)}"]`);
        selectors.push(`[${attr}="${escapeCssValue(value)}"]`);
      }
    });
    
    // Generate combined selectors (multi-attribute for more specificity)
    // This includes role/type attributes which must be combined
    if (uniqueAttrs.length >= 2) {
      // Combine first 2 attributes
      const attr1 = uniqueAttrs[0];
      const attr2 = uniqueAttrs[1];
      if (attr1.attr !== 'class' && attr2.attr !== 'class') {
        selectors.push(`${tag}[${attr1.attr}="${escapeCssValue(attr1.value)}"][${attr2.attr}="${escapeCssValue(attr2.value)}"]`);
      }
    }
    
    // Special handling: combine role/type with first unique attribute
    const roleAttr = uniqueAttrs.find(a => a.attr === 'role');
    const typeAttr = uniqueAttrs.find(a => a.attr === 'type');
    const firstUnique = uniqueAttrs.find(a => !a.combineOnly && a.attr !== 'class');
    
    if (roleAttr && firstUnique) {
      selectors.push(`${tag}[role="${escapeCssValue(roleAttr.value)}"][${firstUnique.attr}="${escapeCssValue(firstUnique.value)}"]`);
    }
    if (typeAttr && firstUnique) {
      selectors.push(`${tag}[type="${escapeCssValue(typeAttr.value)}"][${firstUnique.attr}="${escapeCssValue(firstUnique.value)}"]`);
    }
    
    if (uniqueAttrs.length >= 3) {
      // Combine first 3 attributes
      const attr1 = uniqueAttrs[0];
      const attr2 = uniqueAttrs[1];
      const attr3 = uniqueAttrs[2];
      if (attr1.attr !== 'class' && attr2.attr !== 'class' && attr3.attr !== 'class') {
        selectors.push(`${tag}[${attr1.attr}="${escapeCssValue(attr1.value)}"][${attr2.attr}="${escapeCssValue(attr2.value)}"][${attr3.attr}="${escapeCssValue(attr3.value)}"]`);
      }
    }
    
    // FINAL FALLBACK: If no selectors generated and element has text, create text-based selector
    if (selectors.length === 0) {
      const text = el.textContent?.trim();
      if (text && text.length > 0 && text.length <= 100) {
        console.log(`⚠️ No attribute selectors, falling back to text-based: ${tag}:has-text("${text}")`);
        selectors.push(`${tag}:has-text("${text}")`);
      }
    }
    
    return selectors;
  }

  /**
   * Build table-specific locators for Lightning datatables
   * Handles td/th elements with data-cell-value and data-label attributes
   */
  function buildTableCellSelectors(el: Element): string[] {
    const selectors: string[] = [];
    const tag = el.tagName.toLowerCase();
    
    // Check if element is inside a table cell
    const tableCell = el.closest('td, th');
    if (!tableCell) return selectors;
    
    // Get cell attributes
    const dataCellValue = tableCell.getAttribute('data-cell-value');
    const dataLabel = tableCell.getAttribute('data-label');
    const dataColKey = tableCell.getAttribute('data-col-key-value');
    
    // Strategy 1: Use data-cell-value if available and valid (not "[object Object]")
    // Skip if value is invalid (contains [object which indicates stringification issue)
    if (dataCellValue && !dataCellValue.includes('[object')) {
      selectors.push(`td[data-cell-value="${escapeCssValue(dataCellValue)}"] ${tag}`);
      selectors.push(`th[data-cell-value="${escapeCssValue(dataCellValue)}"] ${tag}`);
      selectors.push(`[data-cell-value="${escapeCssValue(dataCellValue)}"] ${tag}`);
      
      // With tag name for more specificity
      if (tag !== 'span' && tag !== 'div') {
        selectors.push(`td[data-cell-value="${escapeCssValue(dataCellValue)}"] > ${tag}`);
      }
    }
    
    // Strategy 2: Use data-label (column name)
    if (dataLabel) {
      selectors.push(`td[data-label="${escapeCssValue(dataLabel)}"] ${tag}`);
      selectors.push(`th[data-label="${escapeCssValue(dataLabel)}"] ${tag}`);
      selectors.push(`[data-label="${escapeCssValue(dataLabel)}"] ${tag}`);
    }
    
    // Strategy 3: Combine data-label with text content for uniqueness
    const textContent = el.textContent?.trim();
    if (dataLabel && textContent && textContent.length < 50) {
      const safeText = textContent.replace(/"/g, '\\"');
      selectors.push(`td[data-label="${escapeCssValue(dataLabel)}"] ${tag}:has-text("${safeText}")`);
      selectors.push(`[data-label="${escapeCssValue(dataLabel)}"] ${tag}:has-text("${safeText}")`);
    }
    
    // Strategy 4: Lightning datatable specific
    const lightningTable = el.closest('lightning-datatable');
    if (lightningTable) {
      const row = el.closest('tr');
      if (row && dataLabel) {
        // Target specific row by data attribute, then column
        const rowKey = row.getAttribute('data-row-key-value');
        if (rowKey) {
          selectors.push(`tr[data-row-key-value="${escapeCssValue(rowKey)}"] td[data-label="${escapeCssValue(dataLabel)}"] ${tag}`);
        }
        
        // Use row number
        const rowNumber = row.getAttribute('data-row-number');
        if (rowNumber) {
          selectors.push(`tr[data-row-number="${rowNumber}"] td[data-label="${escapeCssValue(dataLabel)}"] ${tag}`);
        }
      }
      
      // Pierce selector for Lightning components
      if (dataLabel) {
        selectors.push(`lightning-datatable >> td[data-label="${escapeCssValue(dataLabel)}"] >> ${tag}`);
      }
    }
    
    // Strategy 5: Column position (less stable but useful fallback)
    if (tableCell.parentElement) {
      const cells = Array.from(tableCell.parentElement.children);
      const colIndex = cells.indexOf(tableCell) + 1;
      if (colIndex > 0) {
        selectors.push(`tr td:nth-child(${colIndex}) ${tag}`);
        selectors.push(`tr th:nth-child(${colIndex}) ${tag}`);
      }
    }
    
    return selectors;
  }

  /**
   * Build label-based selectors for LWC input fields
   * Uses the associated label text as context for more robust selectors
   * Handles lightning-input, lightning-combobox, and similar LWC components
   */
  function buildLabelBasedInputSelectors(el: Element): string[] {
    const selectors: string[] = [];
    const tag = el.tagName.toLowerCase();
    
    // Only for input-type elements
    if (!['input', 'textarea', 'select', 'button'].includes(tag)) return selectors;
    
    // Strategy 1: Find label in LWC container with part="input-text"
    let container = el.closest('div[part="input-text"]');
    if (container) {
      const label = container.querySelector('label');
      if (label) {
        let labelText = label.textContent?.replace(/\s+/g, ' ').trim();
        // Remove required asterisk (*) from label text
        labelText = labelText?.replace(/^\*\s*/, '').replace(/\s*\*$/, '').trim();
        if (labelText && labelText.length > 0 && labelText.length <= 100) {
          const safeLabel = labelText.replace(/"/g, '\\"');
          // Highest priority: label-based selector with has-text
          selectors.push(`div[part="input-text"]:has(label:has-text("${safeLabel}")) input[part="input"]`);
          selectors.push(`div[part="input-text"]:has(label:has-text("${safeLabel}")) ${tag}`);
          console.log(`✅ Added label-based selector for LWC input: label="${labelText}"`);
        }
      }
    }
    
    // Strategy 2: Find label in lightning-input or similar LWC parent
    const lwcParent = el.closest('lightning-input, lightning-textarea, lightning-combobox, lightning-select, lightning-checkbox-group, lightning-radio-group');
    if (lwcParent) {
      // Look for label inside the LWC component
      const label = lwcParent.querySelector('label');
      if (label) {
        let labelText = label.textContent?.replace(/\s+/g, ' ').trim();
        labelText = labelText?.replace(/^\*\s*/, '').replace(/\s*\*$/, '').trim();
        if (labelText && labelText.length > 0 && labelText.length <= 100) {
          const safeLabel = labelText.replace(/"/g, '\\"');
          const lwcTag = lwcParent.tagName.toLowerCase();
          // Use LWC parent + label context
          selectors.push(`${lwcTag}:has(label:has-text("${safeLabel}")) ${tag}`);
          selectors.push(`${lwcTag}:has(label:has-text("${safeLabel}")) ${tag}[part="input"]`);
          console.log(`✅ Added LWC label-based selector: ${lwcTag} with label="${labelText}"`);
        }
      }
      
      // Also check for aria-label on the LWC parent
      const ariaLabel = lwcParent.getAttribute('aria-label') || lwcParent.getAttribute('label');
      if (ariaLabel && ariaLabel.length > 0 && ariaLabel.length <= 100) {
        const safeAriaLabel = ariaLabel.replace(/"/g, '\\"');
        const lwcTag = lwcParent.tagName.toLowerCase();
        selectors.push(`${lwcTag}[aria-label="${safeAriaLabel}"] ${tag}`);
        selectors.push(`${lwcTag}[label="${safeAriaLabel}"] ${tag}`);
      }
    }
    
    // Strategy 3: Find label via for/id relationship
    const inputId = el.getAttribute('id');
    if (inputId) {
      // Find label with matching 'for' attribute in any ancestor
      let searchRoot: Element | null = el.parentElement;
      let depth = 0;
      while (searchRoot && depth < 10) {
        const matchingLabel = searchRoot.querySelector(`label[for="${inputId}"]`);
        if (matchingLabel) {
          let labelText = matchingLabel.textContent?.replace(/\s+/g, ' ').trim();
          labelText = labelText?.replace(/^\*\s*/, '').replace(/\s*\*$/, '').trim();
          if (labelText && labelText.length > 0 && labelText.length <= 100) {
            const safeLabel = labelText.replace(/"/g, '\\"');
            // Use label text + sibling/following input pattern
            selectors.push(`label:has-text("${safeLabel}") ~ div ${tag}`);
            selectors.push(`label:has-text("${safeLabel}") ~ * ${tag}[part="input"]`);
            console.log(`✅ Added for/id label-based selector: label="${labelText}"`);
            break;
          }
        }
        searchRoot = searchRoot.parentElement;
        depth++;
      }
    }
    
    // Strategy 4: Find label in closest form-element container (Salesforce SLDS pattern)
    const sldsFormElement = el.closest('.slds-form-element');
    if (sldsFormElement) {
      const label = sldsFormElement.querySelector('.slds-form-element__label, label');
      if (label) {
        let labelText = label.textContent?.replace(/\s+/g, ' ').trim();
        labelText = labelText?.replace(/^\*\s*/, '').replace(/\s*\*$/, '').trim();
        if (labelText && labelText.length > 0 && labelText.length <= 100) {
          const safeLabel = labelText.replace(/"/g, '\\"');
          selectors.push(`.slds-form-element:has(label:has-text("${safeLabel}")) ${tag}`);
          selectors.push(`.slds-form-element:has(.slds-form-element__label:has-text("${safeLabel}")) ${tag}`);
        }
      }
    }
    
    return selectors;
  }

  /**
   * Enhanced fingerprint creation for table cells
   * Captures column context and cell value
   */
  function enhanceFingerprintForTableCell(element: Element, fingerprint: any): any {
    const tableCell = element.closest('td, th');
    if (!tableCell) return fingerprint;
    
    // Get data-cell-value and validate it
    let dataCellValue = tableCell.getAttribute('data-cell-value') || undefined;
    
    // If data-cell-value is "[object Object]", use the actual element text instead
    if (dataCellValue && dataCellValue.includes('[object')) {
      const cellText = (element.textContent || '').trim();
      dataCellValue = cellText || undefined;
      console.log(`⚠️ Fixed [object Object] in table cell - replaced with actual text: "${cellText}"`);
    }
    
    // Add table-specific fingerprint data
    return {
      ...fingerprint,
      dataCellValue: dataCellValue,
      dataLabel: tableCell.getAttribute('data-label') || undefined,
      dataColKey: tableCell.getAttribute('data-col-key-value') || undefined,
      isInTable: true,
      columnIndex: tableCell.parentElement ? 
        Array.from(tableCell.parentElement.children).indexOf(tableCell) : undefined,
      rowIndex: tableCell.closest('tr') && tableCell.closest('tbody') ?
        Array.from(tableCell.closest('tbody')!.children).indexOf(tableCell.closest('tr')!) : undefined
    };
  }

  function buildShadowPiercingSelectors(el: Element): string[] {
    const selectors: string[] = [];
    const shadowPath = buildShadowPath(el);
    
    // Build Playwright pierce selectors even if only one level of shadow DOM
    const shadowHosts = shadowPath.filter(p => p.shadowHost);
    if (shadowHosts.length > 0) {
      const segments: string[] = [];
      let currentHost: Element | null = null;
      
      for (const { element, shadowHost } of shadowPath) {
        if (shadowHost && shadowHost !== currentHost) {
          // New shadow boundary
          const hostTag = shadowHost.tagName.toLowerCase();
          segments.push(hostTag);
          currentHost = shadowHost;
        }
      }
      
      // Add final element selector with multiple attribute variations
      const attrs = getUniqueAttributes(el);
      const tag = el.tagName.toLowerCase();

      // 🔥 NEW: Get text content for buttons/links to make selectors unique
      const text = getElementText(el);
      
      // 🔥 HIGHEST PRIORITY: Text-based selectors for interactive elements
      if ((tag === 'button' || tag === 'a') && text && text.length > 0 && text.length <= 50) {
        // Text-only selector (most stable)
        selectors.push([...segments, `${tag}:has-text("${text}")`].join(' >> '));
        
        // Exact text match
        if (!text.includes('...')) {
          selectors.push([...segments, `${tag}:has-text("${text}"):has-text("${text}")`].join(' >> '));
        }
        
        // Text + role (if available)
        const roleAttr = attrs.find(a => a.attr === 'role');
        if (roleAttr) {
          selectors.push([...segments, `${tag}[role="${escapeCssValue(roleAttr.value)}"]:has-text("${text}")`].join(' >> '));
        }
      }
      
      if (attrs.length > 0) {
        // Generate selectors for each attribute (skip combineOnly attributes)
        attrs.forEach(({ attr, value, combineOnly }) => {
          // Skip role/type as single attributes
          if (combineOnly) return;
          
          if (attr === 'part') {
            selectors.push([...segments, `${tag}[part="${escapeCssValue(value)}"]`].join(' >> '));
          } else if (attr === 'placeholder') {
            selectors.push([...segments, `${tag}[placeholder="${escapeCssValue(value)}"]`].join(' >> '));
          } else if (attr === 'aria-label') {
            selectors.push([...segments, `${tag}[aria-label="${escapeCssValue(value)}"]`].join(' >> '));
          } else if (attr === 'aria-describedby') {
            selectors.push([...segments, `${tag}[aria-describedby="${escapeCssValue(value)}"]`].join(' >> '));
          } else if (attr === 'name') {
            selectors.push([...segments, `${tag}[name="${escapeCssValue(value)}"]`].join(' >> '));
          } else if (attr === 'data-label') {
            // 🔥 NEW: Add data-label support for Salesforce menu items
            selectors.push([...segments, `${tag}[data-label="${escapeCssValue(value)}"]`].join(' >> '));
          } else if (attr === 'href' && !value.includes('javascript:') && value !== '#') {
            // 🔥 NEW: Add href if it's meaningful (not placeholder)
            selectors.push([...segments, `${tag}[href="${escapeCssValue(value)}"]`].join(' >> '));
          } else if (attr !== 'class') {
            selectors.push([...segments, `${tag}[${attr}="${escapeCssValue(value)}"]`].join(' >> '));
          }
        });
        
        // Generate combined attribute selectors
        if (attrs.length >= 2) {
          const attr1 = attrs[0];
          const attr2 = attrs[1];
          if (attr1.attr !== 'class' && attr2.attr !== 'class') {
            selectors.push([...segments, `${tag}[${attr1.attr}="${escapeCssValue(attr1.value)}"][${attr2.attr}="${escapeCssValue(attr2.value)}"]`].join(' >> '));
          }
        }
        
        // Special: combine role/type with first unique attribute
        const roleAttr = attrs.find(a => a.attr === 'role');
        const typeAttr = attrs.find(a => a.attr === 'type');
        const firstUnique = attrs.find(a => !a.combineOnly && a.attr !== 'class');
        
        if (roleAttr && firstUnique) {
          selectors.push([...segments, `${tag}[role="${escapeCssValue(roleAttr.value)}"][${firstUnique.attr}="${escapeCssValue(firstUnique.value)}"]`].join(' >> '));
        }
        if (typeAttr && firstUnique) {
          selectors.push([...segments, `${tag}[type="${escapeCssValue(typeAttr.value)}"][${firstUnique.attr}="${escapeCssValue(firstUnique.value)}"]`].join(' >> '));
        }
        
        // Generic tag-only selector (fallback)
        selectors.push([...segments, tag].join(' >> '));
      } else {
        selectors.push(segments.join(' >> '));
      }
    }
    
    return selectors;
  }

  function buildParentChildSelectors(el: Element | null, depth: number = 0): string[] {
    if (!el || el.tagName === 'HTML' || depth > maxDepth) return [];

    const selectors: string[] = [];
    const parent = el.parentElement;
    if (!parent) return [];

    const parentTag = parent.tagName.toLowerCase();
    const parentAttrs = getUniqueAttributes(parent);
    const selfAttrs = getUniqueAttributes(el);
    const tag = el.tagName.toLowerCase();

    // Special handling for table cells (th, td) with scope attribute
    if ((parentTag === 'th' || parentTag === 'td') && parent.hasAttribute('scope')) {
      const scope = parent.getAttribute('scope');
      selfAttrs.forEach(({ attr, value, combineOnly }) => {
        // Always generate parent context for generic structural attributes
        if (attr !== 'class') {
          selectors.push(`${parentTag}[scope="${scope}"] ${tag}[${attr}="${escapeCssValue(value)}"]`);
        }
      });
    }

    // CRITICAL: Always combine generic structural attributes with parent context
    // data-refid, data-special-link, data-navigable are NOT unique alone
    const genericStructuralAttrs = selfAttrs.filter(a => 
      a.attr === 'data-refid' || 
      a.attr === 'data-special-link' || 
      a.attr === 'data-navigable'
    );
    
    if (genericStructuralAttrs.length > 0 && parentAttrs.length > 0) {
      const { attr: pAttr, value: pValue } = parentAttrs[0];
      genericStructuralAttrs.forEach(({ attr, value }) => {
        if (pAttr !== 'class') {
          // Parent + structural attribute combo (high priority)
          selectors.push(`${parentTag}[${pAttr}="${escapeCssValue(pValue)}"] > ${tag}[${attr}="${escapeCssValue(value)}"]`);
          selectors.push(`${parentTag}[${pAttr}="${escapeCssValue(pValue)}"] ${tag}[${attr}="${escapeCssValue(value)}"]`);
        } else if (pAttr === 'class') {
          // Even with class parent, add context
          selectors.push(`${parentTag} > ${tag}[${attr}="${escapeCssValue(value)}"]`);
        }
      });
    }

    // Direct parent > child combinations
    if (parentAttrs.length > 0) {
      const { attr: pAttr, value: pValue } = parentAttrs[0];
      
      // Parent attribute + child tag
      if (pAttr !== 'class') {
        selectors.push(`${parentTag}[${pAttr}="${escapeCssValue(pValue)}"] > ${tag}`);
      }
      
      // Parent attribute + child with attributes (skip combineOnly when used alone)
      selfAttrs.forEach(({ attr, value, combineOnly }) => {
        if (attr !== 'class' && pAttr !== 'class' && !combineOnly) {
          selectors.push(`${parentTag}[${pAttr}="${escapeCssValue(pValue)}"] > ${tag}[${attr}="${escapeCssValue(value)}"]`);
        }
      });
    }

    // Parent tag + child attributes (skip combineOnly when used alone)
    selfAttrs.forEach(({ attr, value, combineOnly }) => {
      if (attr !== 'class' && !combineOnly) {
        selectors.push(`${parentTag} > ${tag}[${attr}="${escapeCssValue(value)}"]`);
        selectors.push(`${parentTag} ${tag}[${attr}="${escapeCssValue(value)}"]`); // Descendant
      }
    });

    // Sibling combinators
    Array.from(parent.children).forEach(sib => {
      if (sib === el) return;
      const sibTag = sib.tagName.toLowerCase();
      const sibAttrs = getUniqueAttributes(sib);
      
      if (sibAttrs.length > 0) {
        const { attr, value } = sibAttrs[0];
        if (attr !== 'class') {
          // Sibling + tag
          selectors.push(`${sibTag}[${attr}="${escapeCssValue(value)}"] + ${tag}`);
          
          // Sibling + tag with attribute (skip combineOnly)
          selfAttrs.forEach(({ attr: sAttr, value: sValue, combineOnly: sCombineOnly }) => {
            if (sAttr !== 'class' && !sCombineOnly) {
              selectors.push(`${sibTag}[${attr}="${escapeCssValue(value)}"] + ${tag}[${sAttr}="${escapeCssValue(sValue)}"]`);
            }
          });
        }
      }
    });

    // Recursive call to parent (limit depth to avoid too many selectors)
    if (depth < 2) {
      const parentSelectors = buildParentChildSelectors(parent, depth + 1);
      selectors.push(...parentSelectors);
    }

    return selectors;
  }

  function dedupe(arr: string[]): string[] {
    return Array.from(new Set(arr));
  }

  // 1. Find the actual interactive element (penetrate shadow DOM)
  const element = findActualElement(x, y);
  if (!element) {
    return {
      locatorName: 'unknown',
      locators: [],
      isFromIframe: false,
      iframeSource: 'main',
      iframeId: null,
      iframeSrc: null,
      iframeName: null
    };
  }

  console.log(`✅ Found actual element: <${element.tagName.toLowerCase()}> with attributes:`, getUniqueAttributes(element));

  // ============================================================================
  // DETECT SHADOW DOM / LWC COMPONENTS
  // ============================================================================
  
  const { isLWC, componentName } = detectLWCComponent(element);
  const isInShadowDom = isElementInShadowDOM(element);
  
  console.log(`🔍 Element context: isInShadowDom=${isInShadowDom}, isLWC=${isLWC}, lwcComponent=${componentName || 'N/A'}`);

  let locators: string[] = [];
  
  // ============================================================================
  // FOR SHADOW DOM / LWC: USE ORIGINAL LOGIC (CSS/Playwright only)
  // ============================================================================
  
  if (isInShadowDom || isLWC) {
    console.log('⏭️ Using original locator logic for Shadow DOM/LWC component');
    
    // 🔥 HIGHEST PRIORITY: Label-based selectors for input fields (most robust for LWC)
    const labelBasedSelectors = buildLabelBasedInputSelectors(element);
    if (labelBasedSelectors.length > 0) {
      locators = locators.concat(labelBasedSelectors);
      console.log(`🔍 Label-based selectors (HIGHEST PRIORITY): ${labelBasedSelectors.length}`);
    }
    
    // Table cell selectors (if in table)
    const tableCellSelectors = buildTableCellSelectors(element);
    if (tableCellSelectors.length > 0) {
      locators = locators.concat(tableCellSelectors);
      console.log(`🔍 Table cell selectors: ${tableCellSelectors.length}`);
    }
    
    // Direct CSS attribute selectors
    const attrSelectors = buildSelectorsFromAttributes(element);
    locators = locators.concat(attrSelectors);
    console.log(`🔍 Direct attribute selectors: ${attrSelectors.length}`);
    
    // Playwright auto-piercing methods
    const playwrightLocators = buildPlaywrightLocators(element);
    locators = locators.concat(playwrightLocators);
    console.log(`🔍 Playwright locators: ${playwrightLocators.length}`);

    // Shadow-piercing selectors
    const piercingSelectors = buildShadowPiercingSelectors(element);
    locators = locators.concat(piercingSelectors);
    console.log(`🔍 Pierce selectors: ${piercingSelectors.length}`);

    // Parent/child if needed
    if (locators.length < 5) {
      const parentSelectors = buildParentChildSelectors(element);
      locators = locators.concat(parentSelectors);
      console.log(`🔍 Parent-child selectors: ${parentSelectors.length}`);
    }
  }
  // ============================================================================
  // FOR NORMAL DOM: USE XPATH-FIRST STRATEGY
  // ============================================================================
  else {
    console.log('🎯 Using XPath-first strategy for normal DOM element');
    console.log('📝 Element details:', {
      tag: element.tagName.toLowerCase(),
      text: element.textContent?.trim().substring(0, 50),
      className: element.className,
      attributes: Array.from(element.attributes).map(a => `${a.name}="${a.value}"`)
    });
    
    // 0️⃣ LABEL-BASED SELECTORS FOR INPUT FIELDS (works for all DOMs)
    const labelBasedSelectorsNormal = buildLabelBasedInputSelectors(element);
    if (labelBasedSelectorsNormal.length > 0) {
      locators = locators.concat(labelBasedSelectorsNormal);
      console.log(`🔍 Label-based selectors (HIGH PRIORITY): ${labelBasedSelectorsNormal.length}`);
    }
    
    // 1️⃣ GENERATE ROBUST, UNIQUE XPATHS (HIGHEST PRIORITY)
    const xpathResults = generateRobustXPaths(element);
    console.log(`🔢 XPath generation returned ${xpathResults.length} results`);
    
    // Convert XPath results to locator strings
    xpathResults.forEach(({ xpath, score, strategy }) => {
      locators.push(xpath);
      console.log(`✅ XPath (score: ${score}, strategy: ${strategy}): ${xpath}`);
    });
    
    console.log(`📊 Generated ${xpathResults.length} unique, robust XPaths`);
    
    // 2️⃣ ALWAYS ADD CSS ATTRIBUTE SELECTORS (especially data-testid)
    const attrSelectors = buildSelectorsFromAttributes(element);
    locators = locators.concat(attrSelectors);
    console.log(`🔍 Added ${attrSelectors.length} CSS attribute selectors`);
    
    // 3️⃣ ADD PLAYWRIGHT LOCATORS (text-based, less robust)
    if (locators.length < 20) {
      const playwrightLocators = buildPlaywrightLocators(element);
      locators = locators.concat(playwrightLocators);
      console.log(`🔍 Added ${playwrightLocators.length} Playwright locators`);
    }
    
    // 4️⃣ ADD TABLE CELL SELECTORS (if applicable)
    const tableCellSelectors = buildTableCellSelectors(element);
    if (tableCellSelectors.length > 0) {
      locators = locators.concat(tableCellSelectors);
      console.log(`🔍 Added ${tableCellSelectors.length} table cell selectors`);
    }
  }

  console.log(`📊 Total locators generated: ${locators.length}`);

  // Helper function to score locator by robustness
  const getLocatorPriority = (locator: string): number => {
    // XPath with data-testid (highest priority)
    if (locator.includes('[@data-testid=')) return 100;
    // XPath with id
    if (locator.includes('[@id=') && locator.startsWith('//')) return 95;
    // CSS with data-testid
    if (locator.includes('[data-testid=')) return 90;
    // CSS with id
    if (locator.includes('[id=') && !locator.startsWith('//')) return 88;
    // XPath with name
    if (locator.includes('[@name=') && locator.startsWith('//')) return 85;
    // CSS with href
    if (locator.includes('[href=')) return 83;
    // XPath with href
    if (locator.includes('[@href=') && locator.startsWith('//')) return 82;
    // getByRole
    if (locator.startsWith('getByRole')) return 80;
    // XPath with text
    if (locator.includes('normalize-space()') && locator.startsWith('//')) return 75;
    // getByLabel
    if (locator.startsWith('getByLabel')) return 73;
    // CSS with name
    if (locator.includes('[name=')) return 70;
    // getByPlaceholder
    if (locator.startsWith('getByPlaceholder')) return 68;
    // XPath with attribute
    if (locator.includes('[@') && locator.startsWith('//')) return 65;
    // getByText
    if (locator.startsWith('getByText')) return 60;
    // CSS with multiple attributes
    if ((locator.match(/\[/g) || []).length >= 2) return 55;
    // CSS with single attribute (not class)
    if (locator.includes('[') && !locator.includes('[class=')) return 50;
    // CSS :has-text
    if (locator.includes(':has-text')) return 45;
    // CSS with class
    if (locator.includes('.') || locator.includes('[class=')) return 40;
    // Table cell selectors
    if (locator.includes('>>')) return 35;
    // Indexed XPath (less robust)
    if (locator.startsWith('(//') && locator.includes(')[')) return 30;
    // Generic tag selector
    return 20;
  };

  // Deduplicate, sort by priority, and limit to top 15 locators
  const dedupedLocators = dedupe(locators)
    .sort((a, b) => getLocatorPriority(b) - getLocatorPriority(a)) // Sort by priority (highest first)
    .slice(0, 15); // Keep top 15
  
  console.log(`📊 After dedup and priority sort: ${dedupedLocators.length} unique locators`);
  dedupedLocators.forEach((loc, idx) => {
    console.log(`  ${idx + 1}. [Priority: ${getLocatorPriority(loc)}] ${loc.substring(0, 80)}${loc.length > 80 ? '...' : ''}`);
  });

  // Capture element fingerprint for intelligent matching
  let fingerprint = {
    text: element.textContent?.trim().slice(0, 100) || undefined,
    title: element.getAttribute('title') || undefined,
    href: element.getAttribute('href') || undefined,
    className: element.getAttribute('class') || undefined,
    position: element.parentElement ? Array.from(element.parentElement.children).indexOf(element) : undefined,
    parentText: element.parentElement?.textContent?.trim().slice(0, 100) || undefined,
    id: element.getAttribute('id') || undefined,
    name: element.getAttribute('name') || undefined,
    placeholder: element.getAttribute('placeholder') || undefined,
    type: element.getAttribute('type') || undefined,
    value: element.getAttribute('value') || undefined,
    role: element.getAttribute('role') || undefined,
    ariaLabel: element.getAttribute('aria-label') || undefined,
    tagName: element.tagName.toLowerCase(),
    dataTestId: element.getAttribute('data-testid') || element.getAttribute('data-test-id') || element.getAttribute('data-test') || undefined
  };

  // Enhance fingerprint if element is in a table cell
  fingerprint = enhanceFingerprintForTableCell(element, fingerprint);

  return {
    // Use the same meaningful-name heuristic (id/aria-label/data-testid/name/placeholder/text)
    // that the alt+click in-page modal already uses via generateLocatorName() below — previously
    // this was hardcoded to the bare tag name, which is all right-click ever saw since it never
    // goes through createLocatorModal.
    locatorName: generateLocatorName(element),
    locators: dedupedLocators.map(loc => {
      // Determine type based on locator pattern
      let type = 'css';
      if (loc.includes(' >> ')) {
        type = 'pierce';
      } else if (loc.startsWith('getByRole')) {
        type = 'getByRole';
      } else if (loc.startsWith('getByText')) {
        type = 'getByText';
      } else if (loc.startsWith('getByLabel')) {
        type = 'getByLabel';
      } else if (loc.startsWith('getByPlaceholder')) {
        type = 'getByPlaceholder';
      } else if (loc.startsWith('getByTestId')) {
        type = 'getByTestId';
      } else if (loc.startsWith('getByAltText')) {
        type = 'getByAltText';
      } else if (loc.startsWith('getByTitle')) {
        type = 'getByTitle';
      } else if (loc.startsWith('//')) {
        type = 'xpath';
      }
      
      return { type, locator: loc };
    }),
    isFromIframe: false,
    iframeSource: 'main',
    iframeId: null,
    iframeSrc: null,
    iframeName: null,
    fingerprint: fingerprint
  };
}

/**
 * Legacy synchronous wrapper for backward compatibility
 */
function generateLocatorsFromPoint(x: number, y: number): LocatorData | null {
  // This will be called synchronously, so we need to handle the async function
  // In browser context, we'll return null and let the async version be called directly
  console.log(`⚠️ Legacy generateLocatorsFromPoint called - use generatePlaywrightLocatorsFromPoint instead`);
  return null;
}

// ============================================================================
// OLD HELPER FUNCTIONS - Kept for backward compatibility with UI
// ============================================================================

function resolveElementContext_OLD(x: number, y: number): ElementContext {
  let doc: Document = document;
  let el: Element | null = doc.elementFromPoint(x, y);
  let iframe: HTMLIFrameElement | null = null;

  while (el && el.tagName === "IFRAME") {
    iframe = el as HTMLIFrameElement;
    const rect = iframe.getBoundingClientRect();
    x -= rect.left;
    y -= rect.top;

    if (!iframe.contentDocument) break;
    doc = iframe.contentDocument;
    el = doc.elementFromPoint(x, y);
  }

  if (!el) {
    return {
      element: null,
      isFromIframe: !!iframe,
      iframeElement: iframe,
      shadowHost: null
    };
  }

  // PROMOTE to interactive element immediately
  console.log(`🎯 Element at coordinates: <${el.tagName.toLowerCase()}>`);
  
  // Check if this is a custom element (LWC/Force/Lightning) that might contain interactive children
  const tagName = el.tagName.toLowerCase();
  let shadowHost: Element | null = null;
  let promotedElement = el;
  
  if (tagName.startsWith('force-') || tagName.startsWith('lightning-') || tagName.startsWith('c-')) {
    console.log(`🔍 Detected LWC/custom element, searching for interactive child...`);
    
    let interactiveChild: Element | null = null;
    
    // First check shadowRoot (open shadow DOM)
    const shadowRoot = (el as any).shadowRoot;
    if (shadowRoot) {
      console.log(`🔍 Found open shadowRoot, querying inside...`);
      interactiveChild = shadowRoot.querySelector(
        'input, textarea, select, button, a[href], [contenteditable="true"], [role="button"], [role="textbox"]'
      );
    }
    
    // If no shadowRoot or no interactive child found, check regular children
    if (!interactiveChild) {
      console.log(`🔍 Checking regular children...`);
      interactiveChild = el.querySelector(
        'input, textarea, select, button, a[href], [contenteditable="true"], [role="button"], [role="textbox"]'
      );
    }
    
    if (interactiveChild) {
      console.log(`✅ Found interactive child: <${interactiveChild.tagName.toLowerCase()}>`);
      shadowHost = el; // Original element becomes the shadow host
      promotedElement = interactiveChild;
    } else {
      console.log(`⚠️ No interactive child found in custom element`);
    }
  }

  return {
    element: promotedElement,
    isFromIframe: !!iframe,
    iframeElement: iframe,
    shadowHost
  };
}

/**
 * Checks if element is inside a shadow root and returns host element
 * Handles both native shadow DOM and LWC synthetic shadow DOM
 */
function getShadowHost(el: Element): Element | null {
  console.log(`🔎 getShadowHost called for: <${el.tagName.toLowerCase()}>`);
  
  // Check if we stored the host during normalization (LWC synthetic shadow)
  if ((el as any).__shadowHost) {
    const host = (el as any).__shadowHost;
    console.log(`✅ Found stored shadow host: <${host.tagName.toLowerCase()}${host.id ? '#' + host.id : ''}>`);
    return host;
  }
  
  // Check for native shadow DOM
  let node: Node | null = el;
  while (node) {
    const root = (node as any).getRootNode?.();
    if (root && root !== document && root.host) {
      console.log(`✅ Found native shadow host: <${root.host.tagName.toLowerCase()}${root.host.id ? '#' + root.host.id : ''}>`);
      return root.host;
    }
    node = (node as Element).parentElement;
  }
  
  // For LWC synthetic shadow - check if parent is LWC custom element
  let parent = el.parentElement;
  while (parent) {
    const tagName = parent.tagName.toLowerCase();
    if (tagName.startsWith('force-') || tagName.startsWith('lightning-') || tagName.startsWith('c-')) {
      console.log(`✅ Found LWC parent as shadow host: <${tagName}${parent.id ? '#' + parent.id : ''}>`);
      return parent;
    }
    parent = parent.parentElement;
  }
  
  console.log(`⚠️ No shadow host found`);
  return null;
}

/**
 * Normalizes to actionable element (button, input, link, etc.)
 * Handles both native shadow DOM and Salesforce LWC synthetic shadow DOM
 */
function normalizeTarget(el: Element): Element {
  console.log(`🔎 normalizeTarget called for: <${el.tagName.toLowerCase()}${el.id ? '#' + el.id : ''}>`);  
  
  // First try standard normalization
  const actionable = el.closest(
    'input, button, select, textarea, a, [role], lightning-input'
  );
  
  if (actionable) {
    console.log(`✅ Found actionable via closest(): <${actionable.tagName.toLowerCase()}>`);  
    return actionable;
  }
  
  // Check for shadow root (native shadow DOM)
  const shadowRoot = (el as any).shadowRoot;
  console.log(`🔍 Checking for native shadow root... ${shadowRoot ? 'FOUND' : 'NOT FOUND'}`);
  
  if (shadowRoot) {
    console.log(`🔍 Native shadow root detected, querying for interactable elements...`);
    const interactable = shadowRoot.querySelector(
      'input, textarea, select, button, a[href], [contenteditable="true"], [role="button"], [role="textbox"]'
    );
    if (interactable) {
      const name = interactable.getAttribute('name');
      console.log(`✅ Found interactable in native shadow: <${interactable.tagName.toLowerCase()}${name ? '[name="' + name + '"]' : ''}>`);
      return interactable;
    }
  }
  
  // For LWC synthetic shadow DOM (shadowRoot is null but children exist)
  // LWC custom elements contain their content as regular children
  const tagName = el.tagName.toLowerCase();
  if (tagName.startsWith('force-') || tagName.startsWith('lightning-') || tagName.startsWith('c-')) {
    console.log(`🔍 LWC element detected, checking child elements...`);
    
    // Query all descendants for interactable elements
    const interactable = el.querySelector(
      'input, textarea, select, button, a[href], [contenteditable="true"], [role="button"], [role="textbox"]'
    );
    
    if (interactable) {
      const name = interactable.getAttribute('name');
      console.log(`✅ Found interactable child in LWC: <${interactable.tagName.toLowerCase()}${name ? '[name="' + name + '"]' : ''}>`);
      // Store the host element for later reference
      (interactable as any).__shadowHost = el;
      return interactable;
    } else {
      console.log(`⚠️ No interactable children found in LWC element`);
    }
  }
  
  console.log(`➡️ Returning original element: <${el.tagName.toLowerCase()}>`);
  return el;
}

/**
 * Generates candidate locators using Playwright best practices
 * CRITICAL: Each locator uses DIFFERENT attributes to avoid single point of failure
 */
function generateCandidateLocators(el: Element): LocatorCandidate[] {
  const locators: LocatorCandidate[] = [];
  const usedAttributes = new Set<string>(); // Track which attributes we've used

  const tag = el.tagName.toLowerCase();
  const text = el.textContent?.trim() || '';
  const type = (el as HTMLInputElement).type?.toLowerCase() || '';

  // Helper to check if attribute is already used
  const isAttributeUsed = (attr: string): boolean => usedAttributes.has(attr);
  const markAttributeUsed = (...attrs: string[]) => attrs.forEach(a => usedAttributes.add(a));

  // 1️⃣ Accessibility-first locators (highest priority, use text)
  const ariaLabel = el.getAttribute('aria-label');
  if (ariaLabel && !isAttributeUsed('aria-label')) {
    locators.push({
      type: 'getByLabel',
      locator: `getByLabel("${escapeQuotes(ariaLabel)}")`
    });
    markAttributeUsed('aria-label');
  }

  const role = el.getAttribute('role');
  if (role && text && text.length > 0 && text.length <= 100 && !isAttributeUsed('role-text')) {
    locators.push({
      type: 'getByRole',
      locator: `getByRole("${role}", { name: "${escapeQuotes(text)}" })`
    });
    markAttributeUsed('role-text');
  }
  
  // Special handling for anchor elements (links)
  if (tag === 'a') {
    const href = el.getAttribute('href');
    
    // Prefer href over text for links
    if (href && !isAttributeUsed('href')) {
      locators.push({
        type: 'href',
        locator: `a[href="${href}"]`
      });
      markAttributeUsed('href');
    } else if (text && text.length >= 3 && text.length <= 50 && !isAttributeUsed('text')) {
      locators.push({
        type: 'getByText',
        locator: `getByText("${escapeQuotes(text)}")`
      });
      markAttributeUsed('text');
    }
  }

  // 2️⃣ data-* attributes (test attributes - high priority, stable)
  for (const attr of Array.from(el.attributes)) {
    if (/^data-(test|qa|cy|id|testid)/.test(attr.name) && !isAttributeUsed(attr.name)) {
      locators.push({
        type: 'dataAttribute',
        locator: `[${attr.name}="${attr.value}"]`
      });
      markAttributeUsed(attr.name);
      break; // Only use ONE data-* attribute
    }
  }

  // 3️⃣ name attribute (prefer CSS over XPath)
  const name = el.getAttribute('name');
  if (name && !isAttributeUsed('name')) {
    locators.push({
      type: 'name',
      locator: `${tag}[name="${name}"]`
    });
    markAttributeUsed('name');
  }

  // 4️⃣ ID (stable or partial)
  if (el.id && !isAttributeUsed('id')) {
    const idHasDynamicSuffix = /[-:]\d+$/.test(el.id);
    
    if (idHasDynamicSuffix) {
      const baseId = el.id.replace(/[-:]\d+$/, '');
      locators.push({
        type: 'partialId',
        locator: `[id^="${baseId}"]`
      });
    } else {
      locators.push({
        type: 'id',
        locator: `#${el.id}`
      });
    }
    markAttributeUsed('id');
  }

  // 5️⃣ placeholder attribute
  const placeholder = el.getAttribute('placeholder');
  if (placeholder && !isAttributeUsed('placeholder')) {
    locators.push({
      type: 'placeholder',
      locator: `${tag}[placeholder="${placeholder}"]`
    });
    markAttributeUsed('placeholder');
  }

  // 6️⃣ title attribute
  const titleAttr = el.getAttribute('title');
  if (titleAttr && titleAttr !== placeholder && titleAttr !== ariaLabel && !isAttributeUsed('title')) {
    locators.push({
      type: 'title',
      locator: `${tag}[title="${titleAttr}"]`
    });
    markAttributeUsed('title');
  }

  // 7️⃣ type attribute combined with another unused attribute
  if ((tag === 'input' || tag === 'textarea') && type && type !== 'text' && !isAttributeUsed('type')) {
    // Combine type with first available unused attribute
    if (name && isAttributeUsed('name')) {
      locators.push({
        type: 'typeAndName',
        locator: `${tag}[type="${type}"][name="${name}"]`
      });
      markAttributeUsed('type');
    } else if (placeholder && isAttributeUsed('placeholder')) {
      locators.push({
        type: 'typeAndPlaceholder',
        locator: `${tag}[type="${type}"][placeholder="${placeholder}"]`
      });
      markAttributeUsed('type');
    } else if (titleAttr && isAttributeUsed('title')) {
      locators.push({
        type: 'typeAndTitle',
        locator: `${tag}[type="${type}"][title="${titleAttr}"]`
      });
      markAttributeUsed('type');
    }
  }

  // 8️⃣ ARIA attributes (secondary accessibility)
  const ariaAutocomplete = el.getAttribute('aria-autocomplete');
  if (ariaAutocomplete && tag === 'input' && !isAttributeUsed('aria-autocomplete')) {
    locators.push({
      type: 'ariaAutocomplete',
      locator: `input[aria-autocomplete="${ariaAutocomplete}"]`
    });
    markAttributeUsed('aria-autocomplete');
  }

  const ariaHaspopup = el.getAttribute('aria-haspopup');
  if (ariaHaspopup && (tag === 'input' || tag === 'button') && !isAttributeUsed('aria-haspopup')) {
    locators.push({
      type: 'ariaHaspopup',
      locator: `${tag}[aria-haspopup="${ariaHaspopup}"]`
    });
    markAttributeUsed('aria-haspopup');
  }

  // 9️⃣ value attribute (for buttons, specific inputs)
  const value = el.getAttribute('value');
  if (value && (tag === 'button' || tag === 'input') && !isAttributeUsed('value')) {
    locators.push({
      type: 'value',
      locator: `${tag}[value="${value}"]`
    });
    markAttributeUsed('value');
  }

  // 🔟 alt attribute (for images, buttons with icons)
  const alt = el.getAttribute('alt');
  if (alt && !isAttributeUsed('alt')) {
    locators.push({
      type: 'alt',
      locator: `${tag}[alt="${alt}"]`
    });
    markAttributeUsed('alt');
  }

  // 1️⃣1️⃣ LWC semantic scoping (if not in shadow, use label scoping)
  let lwcHost = el.closest('lightning-input, lightning-combobox, lightning-textarea, lightning-checkbox');
  if (!lwcHost) {
    // Check for custom LWC components (c-*)
    let current = el.parentElement;
    while (current && !lwcHost) {
      if (current.tagName.toLowerCase().startsWith('c-')) {
        lwcHost = current;
        break;
      }
      current = current.parentElement;
    }
  }
  
  if (lwcHost && lwcHost !== el && !isAttributeUsed('lwc-scoped')) {
    const lwcLabel = lwcHost.querySelector('label')?.textContent?.trim();
    if (lwcLabel && lwcLabel.length < 100) {
      locators.push({
        type: 'lwcScoped',
        locator: `${lwcHost.tagName.toLowerCase()}:has(label:text("${escapeQuotes(lwcLabel)}")) ${tag}`
      });
      markAttributeUsed('lwc-scoped');
    }
  }

  // 1️⃣2️⃣ Parent-semantic locators (form scoping with unused attributes)
  const parentLocators = generateParentScopedLocators(el);
  parentLocators.forEach(loc => {
    // Only add if it uses attributes we haven't used yet
    const locatorStr = loc.locator.toLowerCase();
    const usesNewAttribute = !Array.from(usedAttributes).some(attr => 
      locatorStr.includes(`[${attr}=`) || locatorStr.includes(`@${attr}=`)
    );
    if (usesNewAttribute) {
      locators.push(loc);
    }
  });

  // 1️⃣3️⃣ XPath with text (if text not already used and different from role)
  if (text && text.length > 3 && text.length < 100 && !isAttributeUsed('text') && !isAttributeUsed('role-text')) {
    locators.push({
      type: 'xpathText',
      locator: `//${tag}[contains(normalize-space(),"${escapeQuotes(text)}")]`
    });
    markAttributeUsed('text');
  }

  // 1️⃣4️⃣ Class-based selector (if element has semantic class)
  if (el.className && !isAttributeUsed('class')) {
    const classes = el.className.toString().split(' ').filter(c => 
      c && !c.startsWith('slds-') && !/^[a-z]-\d+$/.test(c) // Avoid utility/generated classes
    );
    if (classes.length > 0) {
      locators.push({
        type: 'class',
        locator: `${tag}.${classes[0]}`
      });
      markAttributeUsed('class');
    }
  }

  // 1️⃣5️⃣ FALLBACK: If no locators generated, use tag-based strategies
  if (locators.length === 0) {
    console.log(`⚠️ No attribute-based locators generated, using tag-based fallbacks`);
    
    // Strategy 1: Tag name (for custom elements like force-*, lightning-*)
    if (tag.includes('-')) {
      locators.push({
        type: 'tagOnly',
        locator: tag
      });
      
      locators.push({
        type: 'xpathTag',
        locator: `//${tag}`
      });
    }
    
    // Strategy 2: Look for child elements with useful attributes
    const firstChild = el.querySelector('input, button, a, select, textarea');
    if (firstChild) {
      const childTag = firstChild.tagName.toLowerCase();
      const childName = firstChild.getAttribute('name');
      const childPlaceholder = firstChild.getAttribute('placeholder');
      
      if (childName) {
        locators.push({
          type: 'childName',
          locator: `${tag} ${childTag}[name="${childName}"]`
        });
      }
      
      if (childPlaceholder) {
        locators.push({
          type: 'childPlaceholder',
          locator: `${tag} ${childTag}[placeholder="${childPlaceholder}"]`
        });
      }
      
      if (!childName && !childPlaceholder) {
        locators.push({
          type: 'childTag',
          locator: `${tag} ${childTag}`
        });
      }
    }
    
    // Strategy 3: Parent context (if element has identifiable parent)
    if (el.parentElement && el.parentElement.id) {
      const parentId = el.parentElement.id;
      if (!isUnstableId(parentId)) {
        locators.push({
          type: 'parentId',
          locator: `#${parentId} ${tag}`
        });
      }
    }
    
    // Strategy 4: Sibling position
    const parent = el.parentElement;
    if (parent) {
      const siblings = Array.from(parent.children).filter(c => c.tagName === el.tagName);
      const index = siblings.indexOf(el) + 1;
      
      if (siblings.length > 1 && index > 0) {
        locators.push({
          type: 'nthChild',
          locator: `${tag}:nth-of-type(${index})`
        });
        
        locators.push({
          type: 'xpathIndex',
          locator: `(//${tag})[${index}]`
        });
      } else if (siblings.length === 1) {
        // Only one of this type - very reliable!
        locators.push({
          type: 'tagOnly',
          locator: tag
        });
      }
    }
    
    // Strategy 5: Check for data-* attributes we initially skipped
    for (const attr of Array.from(el.attributes)) {
      const isUnstable = attr.name.includes('aura') || attr.name.includes('lwc') || 
                         attr.name.includes('rendered-by') || attr.name.includes('gtm') ||
                         attr.name.includes('analytics') || attr.name.includes('tracking');
      
      if (attr.name.startsWith('data-') && !isUnstable) {
        locators.push({
          type: 'dataFallback',
          locator: `${tag}[${attr.name}="${attr.value}"]`
        });
        break; // Just one
      }
    }
    
    // Strategy 6: Recursive parent-sibling traversal (up to 10 levels)
    if (locators.length < 5) {
      console.log(`⚠️ Still insufficient locators, using recursive parent-sibling traversal...`);
      const recursiveLocators = generateRecursiveParentSiblingLocators(el, 10);
      locators.push(...recursiveLocators);
    }
  }

  console.log(`📝 Generated ${locators.length} DIVERSE candidates (${usedAttributes.size} unique attributes used)`);
  
  return locators;
}

/**
 * Generates recursive parent-sibling locators up to specified depth
 * Creates both XPath and CSS variants for redundancy
 */
function generateRecursiveParentSiblingLocators(
  el: Element,
  maxDepth: number = 10
): LocatorCandidate[] {
  const locators: LocatorCandidate[] = [];
  const tag = el.tagName.toLowerCase();
  
  // Build parent chain
  const parentChain: Element[] = [];
  let current = el.parentElement;
  let depth = 0;
  
  while (current && depth < maxDepth) {
    parentChain.push(current);
    current = current.parentElement;
    depth++;
  }
  
  console.log(`   Building recursive locators with ${parentChain.length} parent levels`);
  
  // Generate locators for each depth level
  for (let i = 0; i < parentChain.length; i++) {
    const parent = parentChain[i];
    const parentTag = parent.tagName.toLowerCase();
    
    // Strategy 1: Direct parent > child (both CSS and XPath)
    if (i === 0) {
      locators.push({
        type: 'recursiveParent',
        locator: `${parentTag} > ${tag}`
      });
      
      locators.push({
        type: 'recursiveParentXPath',
        locator: `//${parentTag}/${tag}`
      });
    }
    
    // Strategy 2: Parent with ID/class > child
    if (parent.id && !isUnstableId(parent.id)) {
      locators.push({
        type: 'recursiveParentId',
        locator: `#${parent.id} ${tag}`
      });
      
      locators.push({
        type: 'recursiveParentIdXPath',
        locator: `//*[@id="${parent.id}"]//${tag}`
      });
    }
    
    if (parent.className) {
      const firstClass = parent.className.toString().split(' ')[0];
      if (firstClass && !firstClass.startsWith('slds-')) {
        locators.push({
          type: 'recursiveParentClass',
          locator: `${parentTag}.${firstClass} ${tag}`
        });
      }
    }
    
    // Strategy 3: Build path from current parent
    if (i > 0) {
      // Build selector chain (e.g., div > section > article)
      let cssPath = tag;
      let xpathPath = tag;
      
      for (let j = 0; j <= i; j++) {
        const ancestor = parentChain[j];
        const ancestorTag = ancestor.tagName.toLowerCase();
        
        if (j === 0) {
          cssPath = `${ancestorTag} > ${cssPath}`;
          xpathPath = `${ancestorTag}/${xpathPath}`;
        } else {
          cssPath = `${ancestorTag} ${cssPath}`;
          xpathPath = `${ancestorTag}//${xpathPath}`;
        }
      }
      
      locators.push({
        type: `recursiveChain${i + 1}`,
        locator: cssPath
      });
      
      locators.push({
        type: `recursiveChainXPath${i + 1}`,
        locator: `//${xpathPath}`
      });
    }
    
    // Strategy 4: Sibling position at each level
    const siblings = Array.from(parent.children).filter(c => c.tagName === el.tagName);
    const index = siblings.indexOf(el) + 1;
    
    if (index > 0 && siblings.length > 1) {
      locators.push({
        type: `recursiveSibling${i + 1}`,
        locator: `${parentTag} > ${tag}:nth-of-type(${index})`
      });
      
      locators.push({
        type: `recursiveSiblingXPath${i + 1}`,
        locator: `//${parentTag}/${tag}[${index}]`
      });
    }
    
    // Stop if we've generated enough locators
    if (locators.length >= 20) {
      console.log(`   Generated ${locators.length} recursive locators, stopping`);
      break;
    }
  }
  
  console.log(`   Generated ${locators.length} recursive parent-sibling locators`);
  return locators;
}

/**
 * Generates iterative parent-sibling locators to reach minimum 6 locators
 * Uses parent tag + child attributes in increasing levels of specificity
 */
function generateIterativeParentSiblingLocators(
  el: Element,
  target: Element,
  context: ElementContext
): LocatorCandidate[] {
  const locators: LocatorCandidate[] = [];
  const tag = el.tagName.toLowerCase();
  const maxDepth = 3;
  
  console.log(`\n🔄 Generating iterative parent-sibling locators...`);
  
  // Build parent chain
  const parentChain: Element[] = [];
  let current = el.parentElement;
  let depth = 0;
  
  while (current && depth < maxDepth) {
    parentChain.push(current);
    current = current.parentElement;
    depth++;
  }
  
  console.log(`   Found ${parentChain.length} parent levels`);
  
  // Level 1: Parent tag > child tag
  if (parentChain.length > 0) {
    const parent = parentChain[0];
    const parentTag = parent.tagName.toLowerCase();
    
    locators.push({
      type: 'parentChild',
      locator: `${parentTag} > ${tag}`
    });
    
    // Parent tag with class > child tag
    if (parent.className) {
      const firstClass = parent.className.toString().split(' ')[0];
      if (firstClass && !firstClass.startsWith('slds-')) {
        locators.push({
          type: 'parentChild',
          locator: `${parentTag}.${firstClass} > ${tag}`
        });
      }
    }
    
    // Parent tag > child with attribute
    if (el.getAttribute('name')) {
      locators.push({
        type: 'parentChild',
        locator: `${parentTag} > ${tag}[name="${el.getAttribute('name')}"]`
      });
    }
    
    if (el.getAttribute('type')) {
      locators.push({
        type: 'parentChild',
        locator: `${parentTag} > ${tag}[type="${el.getAttribute('type')}"]`
      });
    }
  }
  
  // Level 2: Grandparent > parent > child
  if (parentChain.length > 1) {
    const parent = parentChain[0];
    const grandparent = parentChain[1];
    const parentTag = parent.tagName.toLowerCase();
    const grandparentTag = grandparent.tagName.toLowerCase();
    
    locators.push({
      type: 'grandparentChain',
      locator: `${grandparentTag} ${parentTag} > ${tag}`
    });
    
    // With child attribute
    if (el.getAttribute('name')) {
      locators.push({
        type: 'grandparentChain',
        locator: `${grandparentTag} ${parentTag} ${tag}[name="${el.getAttribute('name')}"]`
      });
    }
  }
  
  // Level 3: Sibling-based (nth-of-type within parent)
  if (parentChain.length > 0) {
    const parent = parentChain[0];
    const siblings = Array.from(parent.children).filter(c => c.tagName === el.tagName);
    const index = siblings.indexOf(el) + 1;
    
    if (index > 0) {
      const parentTag = parent.tagName.toLowerCase();
      
      locators.push({
        type: 'nthOfType',
        locator: `${parentTag} > ${tag}:nth-of-type(${index})`
      });
      
      // With parent class
      if (parent.className) {
        const firstClass = parent.className.toString().split(' ')[0];
        if (firstClass && !firstClass.startsWith('slds-')) {
          locators.push({
            type: 'nthOfType',
            locator: `${parentTag}.${firstClass} > ${tag}:nth-of-type(${index})`
          });
        }
      }
      
      // XPath variant
      locators.push({
        type: 'xpathSibling',
        locator: `//${parentTag}/${tag}[${index}]`
      });
    }
  }
  
  console.log(`   Generated ${locators.length} parent-sibling locators`);
  
  // Validate and score these new locators
  const root = context.isFromIframe && context.iframeElement?.contentDocument
    ? context.iframeElement.contentDocument
    : document;
  
  const validated: LocatorCandidate[] = [];
  
  locators.forEach((loc, idx) => {
    try {
      const validation = validateLocator(loc.locator, target, root);
      if (validation.valid) {
        const baseScore = 5; // Low base score for fallback locators
        const uniquenessBonus = getUniquenessBonus(validation.uniqueness);
        validated.push({
          ...loc,
          score: baseScore + uniquenessBonus
        });
        console.log(`   ✅ [${idx + 1}] ${loc.type}: "${loc.locator}" (score: ${baseScore + uniquenessBonus})`);
      }
    } catch (error : any) {
      // Skip invalid locators
    }
  });
  
  console.log(`   ✅ Validated ${validated.length} parent-sibling locators\n`);
  return validated;
}

/**
 * Generates parent/sibling-scoped locators for semantic context
 * IMPORTANT: Only generates locators that are truly unique within the parent
 */
function generateParentScopedLocators(el: Element): LocatorCandidate[] {
  const result: LocatorCandidate[] = [];
  let parent = el.parentElement;
  let depth = 0;

  while (parent && depth < 4) {
    const parentTag = parent.tagName.toLowerCase();

    // Form-scoped locators (more specific variants)
    if (parentTag === 'form' && el.getAttribute('name')) {
      const inputName = el.getAttribute('name');
      const tag = el.tagName.toLowerCase();
      
      // Count how many elements match the input name in the form
      const matchCount = parent.querySelectorAll(`[name="${inputName}"]`).length;
      
      // Only include form [name="x"] if it's truly unique within the form
      if (matchCount === 1) {
        result.push({
          type: 'parentForm',
          locator: `form [name="${inputName}"]`
        });
      }

      // Option 2: form#id [name="pw"] - form with ID (more specific)
      if (parent.id && !isUnstableId(parent.id)) {
        result.push({
          type: 'parentFormId',
          locator: `form#${parent.id} [name="${inputName}"]`
        });
      }

      // Option 3: form[name="login"] [name="pw"] - form with name attribute (most specific)
      if (parent.getAttribute('name')) {
        result.push({
          type: 'parentFormName',
          locator: `form[name="${parent.getAttribute('name')}"] [name="${inputName}"]`
        });
      }

      // Option 4: form#id input#password - tag + id combination (very specific)
      if (parent.id && el.id && !isUnstableId(parent.id) && !isUnstableId(el.id)) {
        result.push({
          type: 'parentFormIdChild',
          locator: `form#${parent.id} ${tag}#${el.id}`
        });
      }
    }

    // LWC parent-scoped locator
    if (parentTag.startsWith('c-') || parentTag.startsWith('lightning-')) {
      result.push({
        type: 'lwcParent',
        locator: `${parentTag} > ${el.tagName.toLowerCase()}`
      });
    }

    parent = parent.parentElement;
    depth++;
  }

  return result;
}

/**
 * Three-tier validation strategy for Shadow DOM & LWC compatibility
 * Tier 1: Identity match (resolves to target element)
 * Tier 2: Unique within semantic scope (form, lightning component, etc.)
 * Tier 3: Global uniqueness (bonus)
 * 
 * CRITICAL: Does NOT discard non-globally-unique locators!
 * Instead assigns priority scores based on uniqueness level.
 */
function validateScoreAndFilter(
  candidates: LocatorCandidate[],
  target: Element,
  context: ElementContext
): LocatorCandidate[] {
  const root = context.isFromIframe && context.iframeElement?.contentDocument
    ? context.iframeElement.contentDocument
    : document;

  console.log(`\n${'='.repeat(60)}`);
  console.log(`📋 SHADOW/LWC-SAFE VALIDATION: ${candidates.length} candidates`);
  console.log(`   Target: ${target.tagName}${target.id ? '#' + target.id : ''}`);
  console.log(`${'='.repeat(60)}`);
  
  const validatedCandidates: LocatorCandidate[] = [];

  candidates.forEach((c, idx) => {
    try {
      const validation = validateLocator(c.locator, target, root);
      
      console.log(`[${idx + 1}/${candidates.length}] ${c.type}`);
      console.log(`    Locator: "${c.locator}"`);
      console.log(`    Validation: ${validation.valid ? '✅' : '❌'} | Uniqueness: ${validation.uniqueness}`);
      
      if (validation.valid) {
        // Calculate priority score based on base type + uniqueness tier
        const baseScore = getBaseScore(c.type);
        const uniquenessBonus = getUniquenessBonus(validation.uniqueness);
        const finalScore = baseScore + uniquenessBonus;
        
        validatedCandidates.push({
          ...c,
          score: finalScore
        });
        
        console.log(`    Score: ${baseScore} (base) + ${uniquenessBonus} (uniqueness) = ${finalScore}`);
        console.log(`    ✅ KEPT\n`);
      } else {
        console.log(`    ❌ DISCARDED: Does not resolve to target\n`);
      }
    } catch (error : any) {
      console.log(`    ❌ ERROR: ${(error as Error).message}\n`);
    }
  });

  // Sort by score (highest first) and return top 10 (as per flowchart)
  const scored = validatedCandidates
    .sort((a, b) => (b.score ?? 0) - (a.score ?? 0))
    .slice(0, 10);

  console.log(`${'='.repeat(60)}`);
  console.log(`📊 FINAL RESULTS:`);
  console.log(`   ✅ Valid locators: ${scored.length}`);
  console.log(`   🏆 Priority tiers:`);
  
  const tierCounts = scored.reduce((acc, loc) => {
    const tier = loc.score! >= 120 ? 'P1-Global' : 
                 loc.score! >= 100 ? 'P2-Scoped' : 
                 loc.score! >= 70 ? 'P3-Identity' : 'P4-Fallback';
    acc[tier] = (acc[tier] || 0) + 1;
    return acc;
  }, {} as Record<string, number>);
  
  Object.entries(tierCounts).forEach(([tier, count]) => {
    console.log(`      ${tier}: ${count} locators`);
  });
  
  console.log(`${'='.repeat(60)}\n`);
  return scored;
}

/**
 * Three-tier validation for Shadow/LWC compatibility
 * Returns validation result with uniqueness level instead of boolean
 */
function validateLocator(
  selector: string,
  target: Element,
  root: Document = document
): {
  valid: boolean;
  uniqueness: 'GLOBAL' | 'SCOPED' | 'NON_UNIQUE';
} {
  let elements: Element[] = [];
  console.log(`      🔍 Validating: "${selector}"`);

  try {
    // Handle shadow-piercing selectors (>>>)
    if (selector.includes(' >>> ')) {
      const [hostSelector, innerSelector] = selector.split(' >>> ');
      console.log(`      🔍 Shadow piercing: host="${hostSelector}" inner="${innerSelector}"`);
      
      // Find host elements
      let hostElements: Element[];
      if (hostSelector.startsWith('//')) {
        const result = root.evaluate(
          hostSelector,
          root,
          null,
          XPathResult.ORDERED_NODE_SNAPSHOT_TYPE,
          null
        );
        hostElements = Array.from(
          { length: result.snapshotLength },
          (_, i) => result.snapshotItem(i)! as Element
        );
      } else {
        hostElements = Array.from(root.querySelectorAll(hostSelector));
      }
      
      console.log(`      📊 Found ${hostElements.length} host elements`);
      
      // Pierce shadow roots and query inside
      elements = [];
      for (const host of hostElements) {
        const shadowRoot = (host as any).shadowRoot;
        if (shadowRoot) {
          try {
            if (innerSelector.startsWith('//')) {
              const result = shadowRoot.ownerDocument.evaluate(
                innerSelector,
                shadowRoot,
                null,
                XPathResult.ORDERED_NODE_SNAPSHOT_TYPE,
                null
              );
              elements.push(
                ...Array.from(
                  { length: result.snapshotLength },
                  (_, i) => result.snapshotItem(i)! as Element
                )
              );
            } else {
              const shadowElements = Array.from(shadowRoot.querySelectorAll(innerSelector)) as Element[];
              elements.push(...shadowElements);
            }
          } catch (err) {
            console.log(`      ⚠️ Shadow query failed: ${(err as Error).message}`);
          }
        }
      }
    }
    // Resolve elements using appropriate method
    else if (selector.startsWith('//')) {
      const result = root.evaluate(
        selector,
        root,
        null,
        XPathResult.ORDERED_NODE_SNAPSHOT_TYPE,
        null
      );
      elements = Array.from(
        { length: result.snapshotLength },
        (_, i) => result.snapshotItem(i)! as Element
      );
    } else if (selector.startsWith('getBy')) {
      // getBy methods - validate by checking if they would match the target
      // For now, assume they're valid since we can't easily resolve getBy selectors in pure DOM
      // The actual validation will happen when Playwright tries to use them
      // We'll validate based on the attributes that generated the getBy selector
      elements = [target]; // Assume it matches the target for validation purposes
    } else {
      elements = Array.from(root.querySelectorAll(selector));
    }
  } catch (error : any) {
    console.log(`      ❌ Query failed: ${(error as Error).message}`);
    return { valid: false, uniqueness: 'NON_UNIQUE' };
  }

  console.log(`      📊 Found ${elements.length} elements`);

  // Tier 1: Identity match - does selector resolve to our target?
  if (selector.startsWith('getBy')) {
    // For getBy methods, we assume they're valid since we generated them from the target's attributes
    // The actual validation will happen when Playwright uses them
    // We'll give them high priority since they're Playwright's preferred methods
    return { valid: true, uniqueness: 'GLOBAL' };
  } else if (!elements.includes(target)) {
    console.log(`      ❌ Target element not in results`);
    return { valid: false, uniqueness: 'NON_UNIQUE' };
  }

  // 🚨 CRITICAL RULE: A locator that resolves to target is NEVER discarded
  // We only score it differently based on uniqueness tier

  // Tier A: Global uniqueness (BEST - score +100)
  if (elements.length === 1) {
    console.log(`      ✅ TIER A: GLOBAL uniqueness - 1 match globally`);
    return { valid: true, uniqueness: 'GLOBAL' };
  }

  // Tier 3: Scoped uniqueness - unique within semantic scope
  const scope = target.closest(
    'lightning-input, lightning-combobox, form, section, [role="dialog"], [role="main"], c-*, lightning-*'
  );

  console.log(`      🔍 Checking scoped uniqueness, scope: ${scope ? scope.tagName.toLowerCase() : 'none'}`);

  if (scope) {
    try {
      let scopedElements: Element[];
      if (selector.startsWith('//')) {
        // For XPath, use document.evaluate with scope as context
        const result = root.evaluate(
          selector, 
          scope, 
          null, 
          XPathResult.ORDERED_NODE_SNAPSHOT_TYPE, 
          null
        );
        scopedElements = Array.from(
          { length: result.snapshotLength }, 
          (_, i) => result.snapshotItem(i)! as Element
        );
      } else {
        // For CSS selectors, use scope.querySelectorAll
        scopedElements = Array.from(scope.querySelectorAll(selector));
      }
      
      console.log(`      🎯 Found ${scopedElements.length} elements in scope`);
      
      // Check if target is in scope results
      if (scopedElements.includes(target)) {
        if (scopedElements.length === 1) {
          console.log(`      ✅ TIER B: SCOPED uniqueness - unique within ${scope.tagName.toLowerCase()}`);
          return { valid: true, uniqueness: 'SCOPED' };
        }
      }
    } catch (error : any) {
      console.log(`      ⚠️ Scoped query failed: ${(error as Error).message}`);
    }
  }

  // Tier C: Identity match (ACCEPTABLE - score +70)
  // Resolves to target but not unique globally or in scope
  console.log(`      ✅ TIER C: Identity match - resolves to target (${elements.indexOf(target) + 1}/${elements.length})`);
  return { valid: true, uniqueness: 'NON_UNIQUE' };
}

/**
 * Legacy function maintained for compatibility
 */
function pointsToSameElement(
  candidate: LocatorCandidate,
  target: Element,
  root: Document
): boolean {
  const validation = validateLocator(candidate.locator, target, root);
  return validation.valid;
}

/**
 * Resolves a candidate locator to actual elements in DOM
 * CRITICAL: Checks BOTH light DOM AND Shadow DOM (open + closed)
 * This ensures uniqueness validation works across all DOM boundaries
 */
function resolveCandidate(candidate: LocatorCandidate, root: Document): Element[] {
  try {
    const allMatches: Element[] = [];

    // CSS selectors (most candidates)
    if (!candidate.locator.startsWith('//') && !candidate.locator.startsWith('getBy')) {
      // 1️⃣ Check main document light DOM
      const lightDomMatches = Array.from(root.querySelectorAll(candidate.locator));
      allMatches.push(...lightDomMatches);

      // 2️⃣ Check inside OPEN Shadow DOMs (for more accurate validation)
      // Only search shadow DOM if light DOM didn't find exactly 1 match
      if (lightDomMatches.length !== 1) {
        const shadowMatches = searchShadowDOM(candidate.locator, root);
        allMatches.push(...shadowMatches);
      }

      // 3️⃣ Check inside same-origin iframes (only if light DOM + shadow didn't find 1)
      if (allMatches.length !== 1) {
        const iframeMatches = searchIframes(candidate.locator, root);
        allMatches.push(...iframeMatches);
      }

      // Remove duplicates
      return Array.from(new Set(allMatches));
    }

    // XPath selectors (light DOM only, harder to do across shadow)
    if (candidate.locator.startsWith('//')) {
      const xpathResult = root.evaluate(
        candidate.locator,
        root,
        null,
        XPathResult.ORDERED_NODE_SNAPSHOT_TYPE,
        null
      );
      const elements: Element[] = [];
      for (let i = 0; i < xpathResult.snapshotLength; i++) {
        elements.push(xpathResult.snapshotItem(i) as Element);
      }
      return elements;
    }

    return [];
  } catch (error : any) {
    console.warn(`Failed to resolve locator: ${candidate.locator}`, error);
    return [];
  }
}

/**
 * Recursively search inside Shadow DOM (open only - we can't pierce closed)
 */
function searchShadowDOM(selector: string, root: Document | Element): Element[] {
  const matches: Element[] = [];

  function traverse(node: Document | Element | ShadowRoot) {
    try {
      // Check if this is an element with shadowRoot
      if (node instanceof Element && node.shadowRoot) {
        try {
          // Search inside the shadow DOM
          matches.push(...Array.from(node.shadowRoot.querySelectorAll(selector)));

          // Recursively search inside nested shadow DOMs
          node.shadowRoot.querySelectorAll('*').forEach(el => {
            if (el.shadowRoot) {
              matches.push(...searchShadowDOM(selector, el));
            }
          });
        } catch (e) {
          // Closed shadow DOM - can't access, silently skip
        }
      }

      // Continue with children
      const children = node instanceof ShadowRoot 
        ? Array.from(node.children) 
        : Array.from((node as Element).children || []);

      children.forEach(child => {
        traverse(child);
      });
    } catch (e) {
      // Silently skip problematic nodes
    }
  }

  traverse(root);
  return Array.from(new Set(matches)); // Remove duplicates
}

/**
 * Search inside same-origin iframes
 */
function searchIframes(selector: string, root: Document): Element[] {
  const matches: Element[] = [];

  const iframes = root.querySelectorAll('iframe');
  iframes.forEach(iframe => {
    try {
      if (iframe.contentDocument) {
        matches.push(...Array.from(iframe.contentDocument.querySelectorAll(selector)));

        // Also search shadow DOM inside iframe
        matches.push(...searchShadowDOM(selector, iframe.contentDocument));
      }
    } catch (e) {
      // Cross-origin iframe - can't access
    }
  });

  return Array.from(new Set(matches)); // Remove duplicates
}

/**
 * Base score by locator type (Playwright best practices)
 * These are base scores before uniqueness bonuses
 */
function getBaseScore(locatorType: string): number {
  const baseScores: Record<string, number> = {
    // P1: Accessibility (highest base score)
    getByRole: 50,
    getByText: 48,
    getByLabel: 45,
    getByTestId: 40,
    
    // P2: Stable attributes
    href: 38,
    partialHref: 34,
    dataAttribute: 35,
    name: 30,
    'name-tag': 30,
    title: 28,
    placeholder: 25,
    value: 24,
    alt: 23,
    class: 22,
    typeAndTitle: 32,
    typeAndName: 28,
    typeAndPlaceholder: 26,
    typeAndId: 27,
    ariaAutocomplete: 23,
    ariaHaspopup: 22,
    id: 20,
    'id-tag': 21,
    partialId: 15,
    
    // P3: Salesforce LWC-specific
    lwcScoped: 18,
    lwcParent: 16,
    
    // P4: Parent/scoped relationships
    'parentFormIdChild': 14,
    'parentFormName': 12,
    'parentFormId': 11,
    parentForm: 10,
    
    // P5: XPath fallback
    xpathHref: 8,
    xpathId: 7,
    xpath: 6,
    xpathText: 5,
    xpathIdDynamic: 4,
    
    // Iterative parent-sibling (fallback)
    parentChild: 5,
    grandparentChain: 4,
    nthOfType: 3,
    xpathSibling: 3,
    
    // Fallback strategies for elements with no attributes
    tagOnly: 3,
    xpathTag: 3,
    childName: 8,
    childPlaceholder: 7,
    childTag: 2,
    parentId: 6,
    nthChild: 2,
    dataFallback: 10,
    
    // Recursive parent-sibling (deep traversal)
    recursiveParent: 4,
    recursiveParentXPath: 4,
    recursiveParentId: 8,
    recursiveParentIdXPath: 8,
    recursiveParentClass: 3,
    recursiveChain1: 3,
    recursiveChain2: 2,
    recursiveChain3: 1,
    recursiveChain4: 1,
    recursiveChain5: 1,
    recursiveChain6: 1,
    recursiveChain7: 1,
    recursiveChain8: 1,
    recursiveChain9: 1,
    recursiveChain10: 1,
    recursiveChainXPath1: 3,
    recursiveChainXPath2: 2,
    recursiveChainXPath3: 1,
    recursiveChainXPath4: 1,
    recursiveChainXPath5: 1,
    recursiveChainXPath6: 1,
    recursiveChainXPath7: 1,
    recursiveChainXPath8: 1,
    recursiveChainXPath9: 1,
    recursiveChainXPath10: 1,
    recursiveSibling1: 2,
    recursiveSibling2: 1,
    recursiveSibling3: 1,
    recursiveSibling4: 1,
    recursiveSibling5: 1,
    recursiveSiblingXPath1: 2,
    recursiveSiblingXPath2: 1,
    recursiveSiblingXPath3: 1,
    recursiveSiblingXPath4: 1,
    recursiveSiblingXPath5: 1,
    
    // Shadow DOM piercing (high priority - they're very specific)
    shadowPiercing_getByRole: 48,
    shadowPiercing_getByText: 46,
    shadowPiercing_getByLabel: 43,
    shadowPiercing_getByTestId: 38,
    shadowPiercing_id: 42,
    shadowPiercing_name: 40,
    shadowPiercing_placeholder: 38,
    shadowPiercing_dataAttribute: 40,
    shadowPiercingClass_getByRole: 45,
    shadowPiercingClass_getByText: 43,
    shadowPiercingClass_getByLabel: 40,
    shadowPiercingClass_id: 38,
    shadowPiercingClass_name: 36,
    shadowPiercingTag_getByRole: 42,
    shadowPiercingTag_getByText: 40,
    shadowPiercingTag_id: 35,
    shadowPiercingTag_name: 33,
    
    // Tier 8: Last resort fallbacks
    // Tier 8: Indexed (penalty -30)
    xpathIndex: 0,            // 30 - 30
    cssNth: 0,                // 30 - 30
    cssTag: 0,                // 30 - 30
  };

  return baseScores[locatorType] ?? 20;
}

/**
 * Uniqueness bonus based on validation tier
 * Tier A > Tier B > Tier C model (as per strict rules)
 */
function getUniquenessBonus(uniqueness: 'GLOBAL' | 'SCOPED' | 'NON_UNIQUE'): number {
  switch (uniqueness) {
    case 'GLOBAL':    return 100;  // Tier A: Global unique
    case 'SCOPED':    return 85;   // Tier B: Scoped unique
    case 'NON_UNIQUE': return 70;  // Tier C: Identity match
    default:          return 0;
  }
}

/**
 * Legacy function maintained for compatibility
 */
function scoreLocator(c: LocatorCandidate): number {
  return getBaseScore(c.type);
}

/**
 * Builds final LocatorData object for database storage
 */
function buildLocatorData(
  candidates: LocatorCandidate[],
  context: ElementContext
): LocatorData {
  // If element is inside shadow DOM, generate shadow-piercing locators
  let finalLocators: Array<{ type: string; locator: string }> = [];

  if (context.shadowHost) {
    const hostTag = context.shadowHost.tagName.toLowerCase();
    const hostId = context.shadowHost.id;
    const hostClasses = Array.from(context.shadowHost.classList);
    
    console.log(`🔍 Generating shadow-piercing locators for element inside <${hostTag}>`);  
    
    // Generate shadow-piercing locators with >>> syntax
    // Playwright uses >>> to pierce shadow DOM: hostSelector >>> innerSelector
    
    for (const candidate of candidates) {
      // ID-based host selector (highest priority)
      if (hostId) {
        finalLocators.push({
          type: `shadowPiercing_${candidate.type}`,
          locator: `#${hostId} >>> ${candidate.locator}`
        });
      }
      
      // Class-based host selector
      if (hostClasses.length > 0) {
        const classSelector = hostClasses[0]; // Use first class
        finalLocators.push({
          type: `shadowPiercingClass_${candidate.type}`,
          locator: `${hostTag}.${classSelector} >>> ${candidate.locator}`
        });
      }
      
      // Tag-based host selector (fallback)
      finalLocators.push({
        type: `shadowPiercingTag_${candidate.type}`,
        locator: `${hostTag} >>> ${candidate.locator}`
      });
      
      // Limit to avoid too many locators
      if (finalLocators.length >= 15) break;
    }
  } else {
    // No shadow DOM - use candidates directly
    finalLocators = candidates.map(c => ({
      type: c.type,
      locator: c.locator
    }));
  }

  return {
    locatorName: 'auto-generated',
    locators: finalLocators,
    isFromIframe: context.isFromIframe,
    iframeSource: context.isFromIframe ? 'same-origin' : 'main-document',
    iframeId: context.iframeElement?.id || null,
    iframeSrc: context.iframeElement?.src || null,
    iframeName: context.iframeElement?.name || null
  };
}

// ============================================================================
// SHADOW DOM & LWC DETECTION
// ============================================================================

/**
 * Check if element is inside a Shadow DOM
 */
function isElementInShadowDOM(el: Element): boolean {
  const root = (el as any).getRootNode?.();
  return root && root !== document && (root as any).host;
}

/**
 * Detect if element is part of a Lightning Web Component
 */
function detectLWCComponent(el: Element): { isLWC: boolean; componentName?: string } {
  const tagName = el.tagName.toLowerCase();
  
  // LWC custom elements start with c- or lightning-
  if (tagName.startsWith('c-') || tagName.startsWith('lightning-')) {
    return { isLWC: true, componentName: tagName };
  }
  
  // Check parent chain for LWC container
  let current: Element | null = el;
  let depth = 0;
  while (current && depth < 10) {
    const tag = current.tagName.toLowerCase();
    if (tag.startsWith('c-') || tag.startsWith('lightning-')) {
      return { isLWC: true, componentName: tag };
    }
    
    // Check for Aura/LWC attributes
    if (current.hasAttribute('data-aura-rendered-by') || 
        current.hasAttribute('lwc:host') ||
        current.hasAttribute('data-component-id')) {
      return { isLWC: true, componentName: current.getAttribute('data-component-id') || tag };
    }
    
    current = current.parentElement;
    depth++;
  }
  
  return { isLWC: false };
}

//evaluate XPath and return all matching nodes
function evaluateXpath(xpath: any, documentParam: Document | null = null) {
  const xpathEvaluator = new XPathEvaluator();
  const expression = xpathEvaluator.createExpression(xpath);
  const result = expression.evaluate(
    documentParam || document,
    XPathResult.ORDERED_NODE_SNAPSHOT_TYPE,
  );
  return result;
}

// ============================================================================
// HELPER FUNCTIONS
// ============================================================================

function getAttributes(el: Element): Record<string, string> {
  const attrs: Record<string, string> = {};
  for (const attr of Array.from(el.attributes)) {
    attrs[attr.name] = attr.value;
  }
  return attrs;
}

function isUnstableId(id: string): boolean {
  return /^(ember|react|ng-|vue-|ext-|:r|:R|\d{5,}|[a-f0-9]{8,})/.test(id) ||
         /^(globalId|input-\d+|help-message-\d+|error-message-\d+|aura_iteration)/.test(id) ||
         /-\d{3,}$/.test(id);
}

function isShadowDomElement(el: Element): boolean {
  let current: Element | null = el;
  while (current) {
    const root = current.getRootNode();
    if (root instanceof ShadowRoot && (root as ShadowRoot).host) {
      return true;
    }
    current = current.parentElement;
  }
  return false;
}

function escapeQuotes(str: string): string {
  return str.replace(/"/g, '\\"');
}



// ============================================================================
// UI COMPONENTS
// ============================================================================

function createHighlightBox(rect: DOMRect): void {
  removeExistingUI();
  
  const box = document.createElement('div');
  box.id = '__accelq_highlight__';
  box.style.cssText = `
    position: fixed !important;
    top: ${rect.top - 3}px !important;
    left: ${rect.left - 3}px !important;
    width: ${rect.width + 6}px !important;
    height: ${rect.height + 6}px !important;
    border: 3px solid #0066ff !important;
    background: rgba(0, 102, 255, 0.1) !important;
    pointer-events: none !important;
    z-index: 2147483646 !important;
    box-sizing: border-box !important;
    border-radius: 4px !important;
  `;
  document.body.appendChild(box);
}

function removeExistingUI(): void {
  ['__accelq_highlight__', '__accelq_modal__'].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.remove();
  });
}

function generateLocatorName(el: Element): string {
  const tag = el.tagName.toLowerCase();
  const attrs = getAttributes(el);
  
  // Use various attributes to generate meaningful name
  if (attrs['id'] && !isUnstableId(attrs['id'])) {
    return formatName(attrs['id']);
  }
  if (attrs['aria-label']) {
    return formatName(attrs['aria-label']);
  }
  if (attrs['data-testid']) {
    return formatName(attrs['data-testid']);
  }
  if (attrs['name']) {
    return formatName(attrs['name']);
  }
  if (attrs['placeholder']) {
    return formatName(`${tag} ${attrs['placeholder']}`);
  }
  
  const text = el.textContent?.trim();
  if (text && text.length <= 30) {
    return formatName(text);
  }
  
  return formatName(`${tag} element`);
}

function formatName(str: string): string {
  return str
    .replace(/[-_]/g, ' ')
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .replace(/[^a-zA-Z0-9\s]/g, '')
    .trim()
    .substring(0, 50);
}

function createLocatorModal(
  el: Element,
  locators: LocatorEntry[],
  locatorData: UILocatorData
): Promise<LocatorSaveResult> {
  return new Promise((resolve) => {
    try {
      removeExistingUI();
      
      const suggestedName = generateLocatorName(el);
      const tag = el.tagName.toLowerCase();
      
      // Build locator list HTML
      const locatorListHtml = locators.map((loc, i) => `
        <label style="display: flex; align-items: flex-start; padding: 10px 12px; border-bottom: 1px solid #e0e0e0; cursor: pointer; background: ${i === 0 ? '#e3f2fd' : '#fff'};">
          <input type="checkbox" data-id="${loc.id}" ${loc.selected ? 'checked' : ''} style="margin: 3px 10px 0 0; cursor: pointer;">
          <div style="flex: 1; min-width: 0;">
            <div style="display: flex; align-items: center; gap: 8px; margin-bottom: 4px;">
              <span style="background: ${getPriorityColor(loc.priority)}; color: #fff; font-size: 10px; padding: 2px 6px; border-radius: 3px; font-weight: 600;">${loc.priority}</span>
              <span style="color: #0066cc; font-size: 12px; font-weight: 500;">${loc.type}</span>
              ${loc.isUnique ? '<span style="color: #2e7d32; font-size: 10px;">✓ Unique</span>' : '<span style="color: #d32f2f; font-size: 10px;">⚠ Not Unique</span>'}
              <span style="color: #2e7d32; font-size: 10px;">✓ PW Ready</span>
            </div>
            <div style="font-family: monospace; font-size: 12px; color: #555; word-break: break-all; background: #f5f5f5; padding: 4px 8px; border-radius: 4px;">
              ${escapeHtml(loc.displayValue)}
            </div>
          </div>
        </label>
      `).join('');

      // Create iframe for complete isolation from page scripts
      const overlay = document.createElement('div');
      overlay.id = '__accelq_modal__';
      overlay.style.cssText = 'position:fixed;top:0;left:0;width:100vw;height:100vh;background:rgba(0,0,0,0.6);z-index:2147483647;display:flex;align-items:center;justify-content:center;';
      
      const iframe = document.createElement('iframe');
      iframe.style.cssText = 'border:none;width:680px;height:80vh;max-height:700px;border-radius:12px;background:#fff;';
      iframe.setAttribute('sandbox', 'allow-scripts allow-same-origin');
      
      overlay.appendChild(iframe);
      document.body.appendChild(overlay);
      
      // Write content to iframe after it's added to DOM
      const iframeDoc = iframe.contentDocument || iframe.contentWindow?.document;
      if (!iframeDoc) {
        throw new Error('Could not access iframe document');
      }
      

      // CSP-compliant: Use Blob URL for iframe content to avoid inline <script>
      const modalHtml = `<!DOCTYPE html>
<html><head>
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; background: #fff; color: #333; }
    input, button { font-family: inherit; }
    input[type="text"] { caret-color: #333 !important; }
    .modal { display: flex; flex-direction: column; height: 100vh; }
    .header { padding: 16px 20px; border-bottom: 1px solid #e0e0e0; display: flex; justify-content: space-between; align-items: center; background: #f5f5f5; }
    .header h2 { font-size: 18px; font-weight: 600; }
    .close-btn { background: none; border: none; color: #666; cursor: pointer; font-size: 24px; line-height: 1; }
    .content { padding: 20px; overflow-y: auto; flex: 1; }
    .element-info { background: #f8f9fa; border-radius: 8px; padding: 12px; margin-bottom: 16px; border: 1px solid #e0e0e0; }
    .element-tag { color: #0066cc; font-family: monospace; font-size: 13px; }
    .element-meta { font-size: 11px; color: #666; margin-top: 6px; }
    .form-group { margin-bottom: 16px; }
    .form-label { display: block; margin-bottom: 6px; font-size: 13px; font-weight: 500; }
    .form-input { width: 100%; padding: 10px 12px; border: 1px solid #ccc; border-radius: 6px; font-size: 14px; }
    .form-input:focus { outline: 2px solid #0066cc; outline-offset: -2px; }
    /* page.screenshot() (see ise.gateway.ts sendFrame) doesn't capture the native blinking text
       caret — it's an OS/compositor overlay, not part of the paint tree the CDP screenshot snapshots.
       This renders a real DOM caret bar instead, so the streamed frames actually show it. */
    .form-input-wrap { position: relative; }
    .fake-caret {
      position: absolute; top: 50%; width: 1px; height: 16px;
      background: #333; transform: translateY(-50%);
      pointer-events: none; display: none;
    }
    .form-input-wrap.focused .fake-caret { display: block; }
    .error-msg { color: #d32f2f; font-size: 12px; margin-top: 4px; display: none; }
    .tip-box { font-size: 11px; color: #666; margin-bottom: 8px; padding: 8px; background: #e8f5e9; border-radius: 4px; border-left: 3px solid #4caf50; }
    .locator-list { background: #f8f9fa; border-radius: 8px; max-height: 220px; overflow-y: auto; border: 1px solid #e0e0e0; }
    .custom-row { display: flex; gap: 8px; }
    .custom-input { flex: 1; padding: 10px 12px; border: 1px solid #ccc; border-radius: 6px; font-size: 13px; }
    .add-btn { padding: 10px 16px; background: #0066cc; color: #fff; border: none; border-radius: 6px; cursor: pointer; font-size: 13px; font-weight: 500; }
    .footer { padding: 16px 20px; border-top: 1px solid #e0e0e0; display: flex; justify-content: flex-end; gap: 12px; background: #f5f5f5; }
    .cancel-btn { padding: 10px 20px; background: #fff; color: #333; border: 1px solid #ccc; border-radius: 6px; cursor: pointer; font-size: 14px; }
    .save-btn { padding: 10px 24px; background: #0066cc; color: #fff; border: none; border-radius: 6px; cursor: pointer; font-size: 14px; font-weight: 500; }
    .cancel-btn:hover, .add-btn:hover, .save-btn:hover { opacity: 0.9; }
  </style>
</head><body>
  <div class="modal">
    <div class="header">
      <h2>Save Element Locator</h2>
      <button class="close-btn" id="closeBtn">&times;</button>
    </div>
    <div class="content">
      <div class="element-info">
        <div class="element-tag">&lt;${tag}${locatorData.attributes?.id ? ` id=\"${escapeHtml(locatorData.attributes.id)}\"` : ''}${locatorData.isLWC ? ` (LWC: ${locatorData.lwcComponent})` : ''}&gt;</div>
        <div class="element-meta">${locatorData.isInShadowDom ? '🌑 Shadow DOM | ' : ''}${locatorData.isInIframe ? '🖼️ IFrame | ' : ''}${locators.length} unique locators found</div>
      </div>
      <div class="form-group">
        <label class="form-label">Locator Name *</label>
        <div class="form-input-wrap">
          <input type="text" class="form-input" id="locatorName" value="${escapeHtml(suggestedName)}" autocomplete="off">
        </div>
        <div class="error-msg" id="errorMsg"></div>
      </div>
      <div class="form-group">
        <label class="form-label">Select Locators <span style="color:#666;font-weight:normal">(Playwright best practices)</span></label>
        <div class="tip-box">💡 <strong>Tip:</strong> getBy* methods (Role, Text, Label) are most resilient</div>
        <div class="locator-list" id="locatorList">${locatorListHtml}</div>
      </div>
      <div class="form-group">
        <label class="form-label">Add Custom Locator</label>
        <div class="custom-row">
          <input type="text" class="custom-input" id="customLocator" placeholder='e.g., [data-custom="value"] or //div[@id="custom"]'>
          <button class="add-btn" id="addCustomBtn">+ Add</button>
        </div>
      </div>
    </div>
    <div class="footer">
      <button class="cancel-btn" id="cancelBtn">Cancel</button>
      <button class="save-btn" id="saveBtn">Save Locator</button>
    </div>
  </div>
</body></html>`;

      // Modal JS as a string (no eval, no inline <script>)
      const modalJs = `
        const locatorData = ${JSON.stringify(locators)};
        let currentLocators = [...locatorData];
        let customCounter = 100;
        (function setupFakeCaret() {
          const nameInput = document.getElementById('locatorName');
          const wrap = nameInput.parentElement;
          const caret = document.createElement('span');
          caret.className = 'fake-caret';
          wrap.appendChild(caret);

          const style = window.getComputedStyle(nameInput);
          const mirror = document.createElement('span');
          mirror.style.cssText = 'position:absolute;visibility:hidden;white-space:pre;font:' + style.font + ';';
          document.body.appendChild(mirror);

          function updateCaret() {
            mirror.textContent = nameInput.value.substring(0, nameInput.selectionStart || 0);
            caret.style.left = (parseFloat(style.paddingLeft) + mirror.getBoundingClientRect().width - nameInput.scrollLeft) + 'px';
          }
          ['input', 'click', 'keyup'].forEach(function (evt) { nameInput.addEventListener(evt, updateCaret); });
          nameInput.addEventListener('focus', () => { wrap.classList.add('focused'); updateCaret(); });
          nameInput.addEventListener('blur', () => wrap.classList.remove('focused'));
        })();
        document.getElementById('closeBtn').onclick = () => window.parent.postMessage({ type: 'accelq_modal_close', reason: 'closed' }, '*');
        document.getElementById('cancelBtn').onclick = () => window.parent.postMessage({ type: 'accelq_modal_close', reason: 'cancelled' }, '*');
        document.getElementById('addCustomBtn').onclick = () => {
          const input = document.getElementById('customLocator');
          const value = input.value.trim();
          if (!value) return;
          const newLoc = { id: 'custom_' + (customCounter++), type: 'custom', locator: value, displayValue: value, priority: 55, isCustom: true, selected: true, isUnique: true };
          currentLocators.push(newLoc);
          const list = document.getElementById('locatorList');
          const label = document.createElement('label');
          label.style.cssText = 'display:flex;align-items:flex-start;padding:10px 12px;border-bottom:1px solid #e0e0e0;cursor:pointer;background:#e8f5e9;';
          label.innerHTML = '<input type="checkbox" data-id="' + newLoc.id + '" checked style="margin:3px 10px 0 0;cursor:pointer;"><div style="flex:1;min-width:0;"><div style="display:flex;align-items:center;gap:8px;margin-bottom:4px;"><span style="background:#4caf50;color:#fff;font-size:10px;padding:2px 6px;border-radius:3px;font-weight:600;">Custom</span><span style="color:#0066cc;font-size:12px;font-weight:500;">custom</span><span style="color:#2e7d32;font-size:10px;">✓ Unique</span></div><div style="font-family:monospace;font-size:12px;color:#555;word-break:break-all;background:#f5f5f5;padding:4px 8px;border-radius:4px;">' + value.replace(/</g,'&lt;').replace(/>/g,'&gt;') + '</div></div>';
          list.appendChild(label);
          input.value = '';
        };
        document.getElementById('saveBtn').onclick = () => {
          const nameInput = document.getElementById('locatorName');
          const errorDiv = document.getElementById('errorMsg');
          const name = nameInput.value.trim();
          if (!name) {
            errorDiv.textContent = 'Please enter a locator name';
            errorDiv.style.display = 'block';
            nameInput.focus();
            return;
          }
          const checkboxes = document.querySelectorAll('#locatorList input[type="checkbox"]:checked');
          const selectedIds = Array.from(checkboxes).map(cb => cb.dataset.id);
          const selectedLocators = currentLocators.filter(l => selectedIds.includes(l.id));
          if (selectedLocators.length === 0) {
            errorDiv.textContent = 'Please select at least one locator';
            errorDiv.style.display = 'block';
            return;
          }
          window.parent.postMessage({ 
            type: 'accelq_modal_save', 
            name: name, 
            locators: selectedLocators.map(l => ({ type: l.type, locator: l.locator }))
          }, '*');
        };
        setTimeout(() => document.getElementById('locatorName').focus(), 100);
      `;

      // Create a blob for the JS
      const jsBlob = new Blob([modalJs], { type: 'application/javascript' });
      const jsUrl = URL.createObjectURL(jsBlob);

      // Inject a <script src=...> into the iframe HTML
      const htmlWithScript = modalHtml.replace('</body>', `<script src="${jsUrl}"></script></body>`);
      const htmlBlob = new Blob([htmlWithScript], { type: 'text/html' });
      const htmlUrl = URL.createObjectURL(htmlBlob);
      iframe.src = htmlUrl;
      
      // Listen for messages from iframe
      const messageHandler = async (event: MessageEvent) => {
        console.log('[AccelQ Modal] Received message:', event.data);
        if (!event.data || !event.data.type) return;
        
        if (event.data.type === 'accelq_modal_close') {
          window.removeEventListener('message', messageHandler);
          removeExistingUI();
          resolve({ saved: false, cancelled: true, message: event.data.reason || 'cancelled' });
        }
        
        if (event.data.type === 'accelq_modal_save') {
          const finalData: LocatorData = {
            locatorName: event.data.name,
            locators: event.data.locators,
            isFromIframe: locatorData.isInIframe || false,
            iframeSource: locatorData.iframeSrc || 'main-document',
            iframeId: locatorData.iframeId || null,
            iframeSrc: locatorData.iframeSrc || null,
            iframeName: locatorData.iframeName || null,
            fingerprint: (window as any).__currentFingerprint || undefined
          };
          
          try {
            const saveResult: SaveResult = await (window as any).saveLocator(finalData, false);
            
            if (saveResult.success) {
              window.removeEventListener('message', messageHandler);
              removeExistingUI();
              resolve({ saved: true, data: finalData, message: saveResult.message });
            } else if (saveResult.isDuplicate) {
              // Handle duplicate - show message in iframe
              const iframeDoc2 = iframe.contentDocument || iframe.contentWindow?.document;
              if (iframeDoc2) {
                const errorDiv = iframeDoc2.getElementById('errorMsg');
                if (errorDiv) {
                  errorDiv.innerHTML = '⚠️ A locator with this name exists. <button id="replaceBtn" style="background:#ff5722;color:#fff;border:none;padding:4px 8px;border-radius:4px;cursor:pointer;margin-left:8px;">Replace</button>';
                  errorDiv.style.display = 'block';
                  iframeDoc2.getElementById('replaceBtn')?.addEventListener('click', async () => {
                    const replaceResult = await (window as any).saveLocator(finalData, true);
                    if (replaceResult.success) {
                      window.removeEventListener('message', messageHandler);
                      removeExistingUI();
                      resolve({ saved: true, data: finalData, message: 'Replaced' });
                    }
                  });
                }
              }
            } else {
              const iframeDoc2 = iframe.contentDocument || iframe.contentWindow?.document;
              if (iframeDoc2) {
                const errorDiv = iframeDoc2.getElementById('errorMsg');
                if (errorDiv) {
                  errorDiv.textContent = saveResult.message;
                  errorDiv.style.display = 'block';
                }
              }
            }
          } catch (err: any) {
            const iframeDoc2 = iframe.contentDocument || iframe.contentWindow?.document;
            if (iframeDoc2) {
              const errorDiv = iframeDoc2.getElementById('errorMsg');
              if (errorDiv) {
                errorDiv.textContent = err.message || 'Failed to save';
                errorDiv.style.display = 'block';
              }
            }
          }
        }
      };
      
      window.addEventListener('message', messageHandler);
      
      // Click outside to close
      overlay.addEventListener('click', (e) => {
        if (e.target === overlay) {
          window.removeEventListener('message', messageHandler);
          removeExistingUI();
          resolve({ saved: false, cancelled: true, message: 'clicked outside' });
        }
      });
    } catch (err: any) {
      console.error('[AccelQ Modal] Error creating modal:', err);
      removeExistingUI();
      resolve({ saved: false, error: err.message || 'Failed to create modal' });
    }
  });
}

function getPriorityColor(priority: number): string {
  if (priority >= 90) return '#2e7d32';  // Green
  if (priority >= 75) return '#1565c0';  // Blue
  if (priority >= 60) return '#6a1b9a';  // Purple
  if (priority >= 45) return '#ef6c00';  // Orange
  return '#c62828';  // Red
}

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}
function escapeGetByValue(value: string): string {
  return value
    .replace(/\\/g, '\\\\')   // \ → \\
    .replace(/'/g, "\\'")     // ' → \'
    .replace(/"/g, '\\"')     // " → \"
    .replace(/`/g, '\\`')     // ` → \`
    .replace(/\n/g, '\\n')    // newline → \n
    .replace(/\r/g, '\\r')    // carriage return → \r
    .replace(/\t/g, '\\t');   // tab → \t
}
function buildPlaywrightLocators(el: Element): string[] {
  const selectors: string[] = [];
  const tag = el.tagName.toLowerCase();
  
  // 1. getByPlaceholder (auto-pierces Shadow DOM)
  if (el.hasAttribute('placeholder')) {
    const placeholder = el.getAttribute('placeholder');
    if (placeholder && !placeholder.includes('"')) {
      const safePlaceholder = escapeGetByValue(placeholder);
      selectors.push(`getByPlaceholder('${safePlaceholder}')`);
      selectors.push(`getByPlaceholder('${safePlaceholder}', { exact: true })`);
    }
  }
  
  // 2. getByLabel (auto-pierces Shadow DOM)
  const labelText = findLabelForInput(el);
  if (labelText) {
    const safeLabel = escapeGetByValue(labelText);
    selectors.push(`getByLabel('${safeLabel}')`);
    selectors.push(`getByLabel('${safeLabel}', { exact: true })`);
  }
  
  // 3. getByRole (auto-pierces Shadow DOM)
  const role = el.getAttribute('role') || getImplicitRole(tag);
  if (role) {
    // For links/buttons, prioritize unique text content over generic aria-labels
    let uniqueText: string | null = null;
    
    if ((role === 'button' || role === 'link') && el.textContent) {
      const fullText = el.textContent.trim();
      // For links, try to find unique text in direct children (not deeply nested)
      if (role === 'link' && tag === 'a') {
        // Look for text in immediate text nodes or direct div/span children
        const directTextElements = Array.from(el.children).filter(child => 
          ['div', 'span', 'p', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6'].includes(child.tagName.toLowerCase())
        );
        
        // Collect all candidate texts and pick the most descriptive one
        const candidateTexts: string[] = [];
        for (const child of directTextElements) {
          const childText = child.textContent?.trim();
          if (childText && childText.length > 3 && childText.length <= 100) {
            candidateTexts.push(childText);
          }
        }
        
        // Filter out generic badge texts and pick the longest remaining
        const genericPatterns = [
          /^booked \d+\+ times?$/i,
          /^\d+\+ (reviews?|ratings?|items?)$/i,
          /^new$/i,
          /^sale$/i,
          /^popular$/i
        ];
        
        const meaningfulTexts = candidateTexts.filter(text => 
          !genericPatterns.some(pattern => pattern.test(text))
        );
        
        // Pick the longest meaningful text (usually the title/heading)
        if (meaningfulTexts.length > 0) {
          uniqueText = meaningfulTexts.sort((a, b) => b.length - a.length)[0];
        } else if (candidateTexts.length > 0) {
          // Fallback to longest text if all are generic
          uniqueText = candidateTexts.sort((a, b) => b.length - a.length)[0];
        }
      } else if (fullText && fullText.length > 0 && fullText.length <= 100) {
        uniqueText = fullText;
      }
    }
    
    // Use unique text first
    if (uniqueText) {
      const safeText = escapeGetByValue(uniqueText);
      selectors.push(`getByRole('${role}', { name: '${safeText}' })`);  
    }
    
    // Try with aria-label only if it's NOT generic (skip common generic labels)
    const ariaLabel = el.getAttribute('aria-label');
    const genericLabels = ['card', 'item', 'link', 'button', 'test', 'package card', 'labs test or package card'];
    const isGenericLabel = ariaLabel && genericLabels.some(generic => 
      ariaLabel.toLowerCase().includes(generic) && ariaLabel.toLowerCase().length < 50
    );
    
    if (ariaLabel && !isGenericLabel && !uniqueText) {
      const safeAriaLabel = escapeGetByValue(ariaLabel);
      selectors.push(`getByRole('${role}', { name: '${safeAriaLabel}' })`);
    }
    
    if (labelText && !uniqueText) {
      const safeLabel = escapeGetByValue(labelText);
      selectors.push(`getByRole('${role}', { name: '${safeLabel}' })`);
    }
  }
  
  // 4. getByTestId (auto-pierces Shadow DOM)
  const testId = el.getAttribute('data-testid') || el.getAttribute('data-test') || el.getAttribute('data-cy');
  if (testId && testId.trim().length > 0) {
    const safeTestId = escapeGetByValue(testId);
    selectors.push(`getByTestId('${safeTestId}')`);
  }

  // 5️⃣ getByText (for buttons, links with short text)
  if (((tag === 'button' || tag === 'a') || role === 'button' || role === 'link')) {
    let textToUse: string | null = null;
    
    // For links, find unique text in direct children
    if (tag === 'a') {
      const directTextElements = Array.from(el.children).filter(child => 
        ['div', 'span', 'p', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6'].includes(child.tagName.toLowerCase())
      );
      
      // Collect all candidate texts and pick the most descriptive one
      const candidateTexts: string[] = [];
      for (const child of directTextElements) {
        const childText = child.textContent?.trim();
        if (childText && childText.length > 3 && childText.length <= 50) {
          candidateTexts.push(childText);
        }
      }
      
      // Filter out generic badge texts
      const genericPatterns = [
        /^booked \d+\+ times?$/i,
        /^\d+\+ (reviews?|ratings?|items?)$/i,
        /^new$/i,
        /^sale$/i,
        /^popular$/i
      ];
      
      const meaningfulTexts = candidateTexts.filter(text => 
        !genericPatterns.some(pattern => pattern.test(text))
      );
      
      // Pick the longest meaningful text
      if (meaningfulTexts.length > 0) {
        textToUse = meaningfulTexts.sort((a, b) => b.length - a.length)[0];
      } else if (candidateTexts.length > 0) {
        // Fallback to longest text if all are generic
        textToUse = candidateTexts.sort((a, b) => b.length - a.length)[0];
      }
    } else if (el.textContent) {
      const text = el.textContent.trim();
      if (text && text.length > 0 && text.length <= 50) {
        textToUse = text;
      }
    }
    
    if (textToUse) {
      const safeText = escapeGetByValue(textToUse);
      selectors.push(`getByText('${safeText}')`);
      selectors.push(`getByText('${safeText}', { exact: true })`);
    }
  }
  
  // 6️⃣ getByAltText (for images)
  if (tag === 'img' && el.hasAttribute('alt')) {
    const alt = el.getAttribute('alt');
    if (alt && alt.trim().length > 0 && alt.length <= 100) {
      const safeAlt = escapeGetByValue(alt);
      selectors.push(`getByAltText('${safeAlt}')`);
    }
  }
  
  // 7️⃣ getByTitle (for elements with title attribute)
  if (el.hasAttribute('title')) {
    const title = el.getAttribute('title');
    if (title && title.trim().length > 0 && title.length <= 100) {
      const safeTitle = escapeGetByValue(title);
      selectors.push(`getByTitle('${safeTitle}')`);
    }
  }
  
  return selectors;
}

function findLabelForInput(el: Element): string | null {
  // Check for label with 'for' attribute
  const id = el.getAttribute('id');
  if (id) {
    const label = document.querySelector(`label[for="${CSS.escape(id)}"]`);
    if (label && label.textContent) {
      return label.textContent.trim();
    }
  }
  
  // Check for wrapping label
  const parentLabel = el.closest('label');
  if (parentLabel && parentLabel.textContent) {
    return parentLabel.textContent.trim();
  }
  
  // Check for aria-labelledby
  const labelledBy = el.getAttribute('aria-labelledby');
  if (labelledBy) {
    const labelEl = document.getElementById(labelledBy);
    if (labelEl && labelEl.textContent) {
      return labelEl.textContent.trim();
    }
  }
  
  return null;
}

function getImplicitRole(tag: string): string | null {
  const roleMap: Record<string, string> = {
    'input': 'textbox',
    'textarea': 'textbox',
    'button': 'button',
    'a': 'link',
    'select': 'combobox',
    'img': 'img',
    'h1': 'heading',
    'h2': 'heading',
    'h3': 'heading',
    'h4': 'heading',
    'h5': 'heading',
    'h6': 'heading',
    'nav': 'navigation',
    'main': 'main',
    'footer': 'contentinfo',
    'header': 'banner',
    'article': 'article',
    'aside': 'complementary',
    'form': 'form',
    'section': 'region'
  };
  return roleMap[tag] || null;
}

/**
 * Validates if a pierce selector resolves to exactly one element
 * Returns { isUnique, count, index } where index is the position if not unique
 */
function validatePierceSelector(
  selector: string,
  targetElement: Element
): { isUnique: boolean; count: number; index: number } {
  try {
    // Split pierce selector into segments
    const segments = selector.split(' >> ').map(s => s.trim());
    
    // Traverse through shadow DOM following the segments
    let currentContext: Document | ShadowRoot = document;
    let currentElements: Element[] = [document.documentElement];
    
    for (let i = 0; i < segments.length; i++) {
      const segment = segments[i];
      const nextElements: Element[] = [];
      
      for (const el of currentElements) {
        // Query within current element's scope
        let found: Element[];
        if (el === document.documentElement && i === 0) {
          // First segment queries from document
          found = Array.from(document.querySelectorAll(segment));
        } else {
          // Check if element has shadow root
          const shadowRoot = (el as any).shadowRoot;
          if (shadowRoot) {
            found = Array.from(shadowRoot.querySelectorAll(segment));
          } else {
            found = Array.from(el.querySelectorAll(segment));
          }
        }
        nextElements.push(...found);
      }
      
      currentElements = nextElements;
      
      if (currentElements.length === 0) {
        return { isUnique: false, count: 0, index: -1 };
      }
    }
    
    // Check if target element is in the results
    const index = currentElements.indexOf(targetElement);
    
    return {
      isUnique: currentElements.length === 1,
      count: currentElements.length,
      index: index
    };
  } catch (error : any) {
    console.warn(`Failed to validate pierce selector: ${selector}`, error);
    return { isUnique: false, count: 0, index: -1 };
  }
}



// ============================================================================
// XPATH UNIQUENESS VALIDATION AND ENHANCEMENT
// ============================================================================

/**
 * Validates if an XPath locator is unique in the document
 * Returns count of matching elements
 */
function validateXPathUniqueness(xpath: string, targetElement: Element, root: Document = document): { isUnique: boolean; count: number; matchingElements: Element[] } {
  try {
    const result = root.evaluate(
      xpath,
      root,
      null,
      XPathResult.ORDERED_NODE_SNAPSHOT_TYPE,
      null
    );
    
    const matchingElements: Element[] = [];
    for (let i = 0; i < result.snapshotLength; i++) {
      matchingElements.push(result.snapshotItem(i) as Element);
    }
    
    // Check if target element is in the results
    const isTargetIncluded = matchingElements.includes(targetElement);
    
    return {
      isUnique: matchingElements.length === 1 && isTargetIncluded,
      count: matchingElements.length,
      matchingElements: matchingElements
    };
  } catch (error : any) {
    console.warn(`Failed to validate XPath: ${xpath}`, error);
    return { isUnique: false, count: 0, matchingElements: [] };
  }
}

/**
 * Proactively generates robust, unique XPath locators for an element
 * Strategies: attribute-based → text-based → parent-sibling relationships
 * All XPaths are validated for uniqueness before returning
 */
function generateRobustXPaths(element: Element, root: Document = document): Array<{ xpath: string; score: number; strategy: string; isUnique: boolean }> {
  const xpaths: Array<{ xpath: string; score: number; strategy: string; isUnique: boolean }> = [];
  const tag = element.tagName.toLowerCase();
  
  console.log('🎯 Generating robust XPaths for element:', tag);
  
  // Helper to escape text for XPath (handles quotes properly)
  const escapeXPathValue = (value: string): string => {
    // If no quotes, use double quotes
    if (!value.includes('"') && !value.includes("'")) {
      return `"${value}"`;
    }
    // If only double quotes, use single quotes
    if (!value.includes("'")) {
      return `'${value}'`;
    }
    // If only single quotes, use double quotes
    if (!value.includes('"')) {
      return `"${value}"`;
    }
    // If both, use concat() to split the string
    const parts = value.split('"');
    return `concat("${parts.join('", \'"\', "')}")`;
  };
  
  // Helper to test and score XPath
  const testXPath = (xpath: string, score: number, strategy: string) => {
    try {
      const validation = validateXPathUniqueness(xpath, element, root);
      console.log(`🔍 Testing XPath (${strategy}): ${xpath} - Unique: ${validation.isUnique}, Count: ${validation.count}`);
      
      if (validation.isUnique) {
        console.log(`✅ Unique XPath (${strategy}): ${xpath}`);
        xpaths.push({ xpath, score, strategy, isUnique: true });
      } else {
        console.log(`❌ Non-unique XPath (${strategy}, ${validation.count} matches): ${xpath}`);
        // Still add to xpaths array for potential indexing later
        xpaths.push({ xpath, score, strategy, isUnique: false });
      }
    } catch (error : any) {
      console.error(`❌ Error testing XPath (${strategy}): ${xpath}`, error);
    }
  };
  
  // Get stable attributes (filter out non-robust ones and CSS-in-JS classes)
  const isCSSInJS = (value: string): boolean => {
    // Match CSS-in-JS patterns like e-css-*, css-*, sc-*, jsx-*, MuiButton-*, makeStyles-*, jss[0-9]+
    return /^(e-css-|css-|sc-|jsx-|Mui[A-Z][a-z]+-|makeStyles-|jss\d+)/.test(value) || value.startsWith('css-');
  };
  
  const stableAttrs = Array.from(element.attributes).filter(attr => 
    !UNSTABLE_ATTRIBUTES.has(attr.name) && 
    attr.name !== 'tabindex' &&  // tabindex is often "0" on many elements - not unique
    attr.name !== 'draggable' &&  // draggable is often "true"/"false" - not unique
    attr.name !== 'contenteditable' &&  // contenteditable is often "true"/"false" - not unique
    attr.value && 
    attr.value.length > 0 &&
    attr.value.length < 100 &&
    !attr.value.includes('lwc-') &&
    !isCSSInJS(attr.value)  // Filter out CSS-in-JS patterns
  );
  
  // ======================
  // STRATEGY 1: ATTRIBUTE-BASED XPATHS (HIGHEST PRIORITY - Most Robust)
  // ======================
  
  // 1a. data-testid (score: 100 - most reliable)
  const testId = element.getAttribute('data-testid') || element.getAttribute('data-test-id') || element.getAttribute('data-test');
  if (testId) {
    const escapedTestId = escapeXPathValue(testId);
    testXPath(`//${tag}[@data-testid=${escapedTestId}]`, 100, 'data-testid');
    testXPath(`//*[@data-testid=${escapedTestId}]`, 100, 'data-testid-any');
  }
  
  // 1b. id attribute (score: 95 - very reliable if not dynamic)
  const id = element.getAttribute('id');
  if (id && !/\d{3,}/.test(id) && !id.includes('lwc-')) { // Skip dynamic IDs and LWC internal IDs
    const escapedId = escapeXPathValue(id);
    testXPath(`//${tag}[@id=${escapedId}]`, 95, 'id');
    testXPath(`//*[@id=${escapedId}]`, 95, 'id-any');
  }
  
  // 1c. name attribute (score: 90 - common for form fields)
  const name = element.getAttribute('name');
  if (name && name.length < 50) {
    const escapedName = escapeXPathValue(name);
    testXPath(`//${tag}[@name=${escapedName}]`, 90, 'name');
  }
  
  // 1d. href attribute (score: 85 - good for links, but may contain dynamic IDs)
  const href = element.getAttribute('href');
  if (href && href.length < 200 && !href.includes('javascript:') && href !== '#') {
    // Skip if contains Salesforce record IDs (15-18 chars)
    if (!/[a-zA-Z0-9]{15,18}/.test(href)) {
      const escapedHref = escapeXPathValue(href);
      testXPath(`//${tag}[@href=${escapedHref}]`, 85, 'href');
    }
  }
  
  // 1e. aria-label (score: 80 - good for accessibility, but check if generic)
  const ariaLabel = element.getAttribute('aria-label');
  if (ariaLabel && ariaLabel.length < 100) {
    // Skip generic labels
    const genericLabels = ['card', 'item', 'link', 'button', 'test', 'package card', 'labs test or package card', 'menu', 'navigation'];
    const isGeneric = genericLabels.some(generic => 
      ariaLabel.toLowerCase().includes(generic) && ariaLabel.length < 50
    );
    
    if (!isGeneric) {
      const escapedAriaLabel = escapeXPathValue(ariaLabel);
      testXPath(`//${tag}[@aria-label=${escapedAriaLabel}]`, 80, 'aria-label');
    }
  }
  
  // 1f. title attribute (score: 75 - useful but may be dynamic)
  const title = element.getAttribute('title');
  if (title && title.length < 100 && !/[a-zA-Z0-9]{15,18}/.test(title)) {
    const escapedTitle = escapeXPathValue(title);
    testXPath(`//${tag}[@title=${escapedTitle}]`, 75, 'title');
  }
  
  // 1g. placeholder (score: 85 - very stable for inputs)
  const placeholder = element.getAttribute('placeholder');
  if (placeholder && placeholder.length < 100) {
    const escapedPlaceholder = escapeXPathValue(placeholder);
    testXPath(`//${tag}[@placeholder=${escapedPlaceholder}]`, 85, 'placeholder');
  }
  
  // 1h. type + value combination (score: 80 - for inputs)
  const type = element.getAttribute('type');
  const value = element.getAttribute('value');
  if (type && value && value.length < 100) {
    const escapedType = escapeXPathValue(type);
    const escapedValue = escapeXPathValue(value);
    testXPath(`//${tag}[@type=${escapedType} and @value=${escapedValue}]`, 80, 'type+value');
  }
  
  // 1i. Multiple attribute combinations (score: 90 - more specific)
  if (stableAttrs.length >= 2) {
    const attr1 = stableAttrs[0];
    const attr2 = stableAttrs[1];
    const escapedAttr1 = escapeXPathValue(attr1.value);
    const escapedAttr2 = escapeXPathValue(attr2.value);
    testXPath(`//${tag}[@${attr1.name}=${escapedAttr1} and @${attr2.name}=${escapedAttr2}]`, 90, 'multi-attribute');
  }
  
  // ======================
  // STRATEGY 2: TEXT-BASED XPATHS (MEDIUM PRIORITY)
  // Generate text XPaths if element has meaningful text (< 5 attribute XPaths)
  // ======================
  
  // Get visible text content
  const text = element.textContent?.trim();
  if (text && text.length > 0 && text.length <= 100 && xpaths.filter(x => x.isUnique).length < 5) {
    const escapedText = escapeXPathValue(text);
    
    // 2a. Exact text match (score: 70)
    testXPath(`//${tag}[normalize-space()=${escapedText}]`, 70, 'exact-text');
    
    // 2b. Text + attribute (score: 85 - more robust) - only if we have attributes
    if (stableAttrs.length > 0) {
      const attr = stableAttrs[0];
      const escapedAttrValue = escapeXPathValue(attr.value);
      testXPath(`//${tag}[@${attr.name}=${escapedAttrValue} and normalize-space()=${escapedText}]`, 85, 'attribute+text');
    }
  }
  
  // ======================
  // STRATEGY 3: PARENT-BASED XPATHS (CONTEXTUAL)
  // Only generate if we don't have enough direct XPaths
  // Go up to 3 levels deep for parent context
  // ======================
  
  if (xpaths.filter(x => x.isUnique).length < 5) {
    const parent = element.parentElement;
  if (parent) {
    const parentTag = parent.tagName.toLowerCase();
    const parentId = parent.getAttribute('id');
    const parentTestId = parent.getAttribute('data-testid');
    
    // 3a. Parent with unique ID (score: 80)
    if (parentId && !/\d{3,}/.test(parentId) && !parentId.includes('lwc-')) {
      const escapedParentId = escapeXPathValue(parentId);
      testXPath(`//${parentTag}[@id=${escapedParentId}]/${tag}`, 80, 'parent-id');
      testXPath(`//*[@id=${escapedParentId}]/${tag}`, 80, 'parent-id-any');
      
      // Parent ID + child attribute
      if (stableAttrs.length > 0) {
        const attr = stableAttrs[0];
        const escapedAttrValue = escapeXPathValue(attr.value);
        testXPath(`//${parentTag}[@id=${escapedParentId}]/${tag}[@${attr.name}=${escapedAttrValue}]`, 85, 'parent-id+child-attr');
      }
    }
    
    // 3b. Parent with data-testid (score: 85)
    if (parentTestId) {
      const escapedParentTestId = escapeXPathValue(parentTestId);
      testXPath(`//${parentTag}[@data-testid=${escapedParentTestId}]/${tag}`, 85, 'parent-testid');
      
      // Parent testid + child attribute
      if (stableAttrs.length > 0) {
        const attr = stableAttrs[0];
        const escapedAttrValue = escapeXPathValue(attr.value);
        testXPath(`//${parentTag}[@data-testid=${escapedParentTestId}]/${tag}[@${attr.name}=${escapedAttrValue}]`, 90, 'parent-testid+child-attr');
      }
    }
    
    // 3c. Parent with stable attribute (score: 75)
    const parentAttrs = Array.from(parent.attributes).filter(attr => 
      !UNSTABLE_ATTRIBUTES.has(attr.name) && 
      attr.value && 
      attr.value.length > 0 &&
      attr.value.length < 100
    );
    
    if (parentAttrs.length > 0) {
      const pAttr = parentAttrs[0];
      const escapedPAttrValue = escapeXPathValue(pAttr.value);
      testXPath(`//${parentTag}[@${pAttr.name}=${escapedPAttrValue}]/${tag}`, 75, 'parent-attr');
      
      // Parent attr + child attr
      if (stableAttrs.length > 0) {
        const cAttr = stableAttrs[0];
        const escapedCAttrValue = escapeXPathValue(cAttr.value);
        testXPath(`//${parentTag}[@${pAttr.name}=${escapedPAttrValue}]/${tag}[@${cAttr.name}=${escapedCAttrValue}]`, 80, 'parent-attr+child-attr');
      }
    }
  }  // End parent null check
  }  // End of parent strategy if-block (< 5 unique XPaths check)
  
  // ======================
  // STRATEGY 4: SIBLING-BASED XPATHS (POSITIONAL)
  // Only generate if still need more XPaths
  // ======================
  
  if (xpaths.filter(x => x.isUnique).length < 5) {
    const parent = element.parentElement;
    if (parent) {
      const siblings = Array.from(parent.children);
    const elementIndex = siblings.indexOf(element);
    
    // 4a. Preceding sibling with unique attribute
    if (elementIndex > 0) {
      const precedingSibling = siblings[elementIndex - 1];
      const siblingTag = precedingSibling.tagName.toLowerCase();
      const siblingId = precedingSibling.getAttribute('id');
      const siblingTestId = precedingSibling.getAttribute('data-testid');
      
      if (siblingId && !/\d{3,}/.test(siblingId)) {
        const escapedSiblingId = escapeXPathValue(siblingId);
        testXPath(`//${siblingTag}[@id=${escapedSiblingId}]/following-sibling::${tag}[1]`, 75, 'sibling-id-following');
      }
      
      if (siblingTestId) {
        const escapedSiblingTestId = escapeXPathValue(siblingTestId);
        testXPath(`//${siblingTag}[@data-testid=${escapedSiblingTestId}]/following-sibling::${tag}[1]`, 80, 'sibling-testid-following');
      }
    }
    
    // 4b. Position within parent (score: 60 - less robust but works)
    const sameTagSiblings = siblings.filter(s => s.tagName === element.tagName);
    const position = sameTagSiblings.indexOf(element) + 1;
    
      if (position > 0) {
        // With parent context
        if (parent.getAttribute('id')) {
          const parentId = parent.getAttribute('id');
          if (parentId && !/\d{3,}/.test(parentId)) {
            const escapedParentId = escapeXPathValue(parentId);
            testXPath(`//${parent.tagName.toLowerCase()}[@id=${escapedParentId}]/${tag}[${position}]`, 70, 'parent-id+position');
          }
        } else {
          testXPath(`//${parent.tagName.toLowerCase()}/${tag}[${position}]`, 60, 'parent+position');
        }
      }
    }  // End parent null check
  }  // End if-block checking xpaths.filter < 5
  
  // ======================
  // STRATEGY 5: GRANDPARENT-BASED XPATHS (DEEPER CONTEXT)
  // Only generate if still need more XPaths
  // Go up to 3 levels: parent → grandparent → great-grandparent
  // ======================
  
  if (xpaths.filter(x => x.isUnique).length < 5) {
    const parent = element.parentElement;
    const grandparent = parent?.parentElement;
  if (grandparent && parent) {
    const grandparentId = grandparent.getAttribute('id');
    const grandparentTestId = grandparent.getAttribute('data-testid');
    const parentTag = parent.tagName.toLowerCase();
    
    // Grandparent with ID
    if (grandparentId && !/\d{3,}/.test(grandparentId)) {
      const escapedGrandparentId = escapeXPathValue(grandparentId);
      testXPath(`//${grandparent.tagName.toLowerCase()}[@id=${escapedGrandparentId}]/${parentTag}/${tag}`, 75, 'grandparent-id');
      
      // Grandparent + child attribute
      if (stableAttrs.length > 0) {
        const attr = stableAttrs[0];
        const escapedAttrValue = escapeXPathValue(attr.value);
        testXPath(`//${grandparent.tagName.toLowerCase()}[@id=${escapedGrandparentId}]/${parentTag}/${tag}[@${attr.name}=${escapedAttrValue}]`, 80, 'grandparent-id+child-attr');
      }
    }
    
    if (grandparentTestId) {
      const escapedGrandparentTestId = escapeXPathValue(grandparentTestId);
      testXPath(`//${grandparent.tagName.toLowerCase()}[@data-testid=${escapedGrandparentTestId}]/${parentTag}/${tag}`, 80, 'grandparent-testid');
    }
    
    // Try great-grandparent level for even deeper context
    const greatGrandparent = grandparent.parentElement;
    if (greatGrandparent) {
      const greatGrandparentId = greatGrandparent.getAttribute('id');
      const greatGrandparentTestId = greatGrandparent.getAttribute('data-testid');
      const grandparentTag = grandparent.tagName.toLowerCase();
      
      if (greatGrandparentId && !/\d{3,}/.test(greatGrandparentId)) {
        const escapedGreatGrandparentId = escapeXPathValue(greatGrandparentId);
        testXPath(`//${greatGrandparent.tagName.toLowerCase()}[@id=${escapedGreatGrandparentId}]/${grandparentTag}/${parentTag}/${tag}`, 70, 'great-grandparent-id');
        
        if (stableAttrs.length > 0) {
          const attr = stableAttrs[0];
          const escapedAttrValue = escapeXPathValue(attr.value);
          testXPath(`//${greatGrandparent.tagName.toLowerCase()}[@id=${escapedGreatGrandparentId}]/${grandparentTag}/${parentTag}/${tag}[@${attr.name}=${escapedAttrValue}]`, 75, 'great-grandparent-id+child-attr');
        }
      }
      
      if (greatGrandparentTestId) {
        const escapedGreatGrandparentTestId = escapeXPathValue(greatGrandparentTestId);
        testXPath(`//${greatGrandparent.tagName.toLowerCase()}[@data-testid=${escapedGreatGrandparentTestId}]/${grandparentTag}/${parentTag}/${tag}`, 75, 'great-grandparent-testid');
      }
    }
  }  // End grandparent && parent check
  }  // End of grandparent strategy if-block (< 5 unique XPaths check)
  
  // Sort by score (highest first) and return only unique ones, limit to top 12 XPaths
  const uniqueXPaths = xpaths
    .filter(x => x.isUnique)
    .sort((a, b) => b.score - a.score)
    .slice(0, 12);  // Limit to 12 best XPaths
  
  console.log(`📊 Generated ${uniqueXPaths.length} unique XPaths out of ${xpaths.length} attempted`);
  
  // ======================
  // FALLBACK: INDEXED XPATHS
  // If no unique XPaths found, use indexed XPaths as last resort
  // ======================
  
  if (uniqueXPaths.length === 0) {
    console.warn(`⚠️ No unique XPaths found (tried ${xpaths.length} strategies), falling back to indexed XPaths`);
    
    // Get the best non-unique XPaths and add index
    const indexedXPaths = xpaths
      .sort((a, b) => b.score - a.score)
      .slice(0, 5)  // Take top 5 non-unique XPaths
      .map(xpathObj => {
        const { xpath, score, strategy } = xpathObj;
        const validation = validateXPathUniqueness(xpath, element, root);
        
        if (validation.matchingElements.length > 0) {
          // Find the index of target element in matching elements
          const index = validation.matchingElements.indexOf(element) + 1;
          
          if (index > 0) {
            const indexedXPath = `(${xpath})[${index}]`;
            console.log(`🔢 Indexed XPath (score: ${score - 20}, strategy: ${strategy}-indexed): ${indexedXPath}`);
            
            return {
              xpath: indexedXPath,
              score: score - 20, // Reduce score because indexed XPaths are less robust
              strategy: `${strategy}-indexed`,
              isUnique: true // Indexed XPath points to specific element
            };
          }
        }
        
        return null;
      })
      .filter(x => x !== null) as Array<{ xpath: string; score: number; strategy: string; isUnique: boolean }>;
    
    if (indexedXPaths.length > 0) {
      console.log(`✅ Generated ${indexedXPaths.length} indexed XPaths as fallback:`, indexedXPaths.map(x => x.xpath));
      return indexedXPaths;
    } else {
      console.error(`❌ Failed to generate indexed XPaths from ${xpaths.length} non-unique XPaths`);
    }
  }
  
  console.log(`📤 Returning ${uniqueXPaths.length} unique XPaths`);
  return uniqueXPaths;
}

/**
 * Enhances non-unique XPath with parent/sibling/grandparent/nth-position strategies
 * Returns array of enhanced XPath expressions
 */
function enhanceXPathWithContext(xpath: string, targetElement: Element, root: Document = document): string[] {
  const enhancedXPaths: string[] = [];
  
  // Strategy 1: Add parent context
  const parent = targetElement.parentElement;
  if (parent) {
    const parentTag = parent.tagName.toLowerCase();
    
    // Parent tag + child xpath
    const baseXPath = xpath.startsWith('//') ? xpath.substring(2) : xpath;
    enhancedXPaths.push(`//${parentTag}/${baseXPath}`);
    
    // Parent with ID + child xpath
    const parentId = parent.getAttribute('id');
    if (parentId && !/\d{2,}/.test(parentId)) { // Skip dynamic IDs
      enhancedXPaths.push(`//${parentTag}[@id="${parentId}"]/${baseXPath}`);
      enhancedXPaths.push(`//*[@id="${parentId}"]/${baseXPath}`);
    }
    
    // Parent with any unique attribute (skip class - not robust)
    const parentAttrs = Array.from(parent.attributes).filter(attr => 
      !UNSTABLE_ATTRIBUTES.has(attr.name) && 
      attr.value && 
      attr.value.length > 0 &&
      attr.value.length < 100
    );
    if (parentAttrs.length > 0) {
      const attr = parentAttrs[0];
      enhancedXPaths.push(`//${parentTag}[@${attr.name}="${attr.value}"]/${baseXPath}`);
    }
  }
  
  // Strategy 2: Add grandparent context
  const grandparent = parent?.parentElement;
  if (grandparent && parent) {
    const grandparentTag = grandparent.tagName.toLowerCase();
    const parentTag = parent.tagName.toLowerCase();
    const baseXPath = xpath.startsWith('//') ? xpath.substring(2) : xpath;
    
    enhancedXPaths.push(`//${grandparentTag}/${parentTag}/${baseXPath}`);
    
    // Grandparent with ID
    const grandparentId = grandparent.getAttribute('id');
    if (grandparentId && !/\d{2,}/.test(grandparentId)) {
      enhancedXPaths.push(`//${grandparentTag}[@id="${grandparentId}"]/${parentTag}/${baseXPath}`);
    }
  }
  
  // Strategy 3: Add nth-position within parent
  if (parent) {
    const siblings = Array.from(parent.children).filter(child => 
      child.tagName === targetElement.tagName
    );
    const position = siblings.indexOf(targetElement) + 1;
    
    if (position > 0) {
      const tag = targetElement.tagName.toLowerCase();
      const parentTag = parent.tagName.toLowerCase();
      
      // XPath with position predicate
      enhancedXPaths.push(`//${parentTag}/${tag}[${position}]`);
      
      // With parent ID
      const parentId = parent.getAttribute('id');
      if (parentId && !/\d{2,}/.test(parentId)) {
        enhancedXPaths.push(`//${parentTag}[@id="${parentId}"]/${tag}[${position}]`);
      }
      
      // Global position
      const allSiblings = Array.from(document.querySelectorAll(tag));
      const globalPosition = allSiblings.indexOf(targetElement) + 1;
      if (globalPosition > 0) {
        enhancedXPaths.push(`(//${tag})[${globalPosition}]`);
      }
    }
  }
  
  // Strategy 4: Add sibling context (preceding or following sibling with unique attribute)
  if (parent) {
    const siblings = Array.from(parent.children);
    const elementIndex = siblings.indexOf(targetElement);
    
    // Check preceding sibling
    if (elementIndex > 0) {
      const precedingSibling = siblings[elementIndex - 1];
      const siblingTag = precedingSibling.tagName.toLowerCase();
      const siblingId = precedingSibling.getAttribute('id');
      
      if (siblingId && !/\d{2,}/.test(siblingId)) {
        const tag = targetElement.tagName.toLowerCase();
        enhancedXPaths.push(`//${siblingTag}[@id="${siblingId}"]/following-sibling::${tag}[1]`);
      }
    }
    
    // Check following sibling
    if (elementIndex < siblings.length - 1) {
      const followingSibling = siblings[elementIndex + 1];
      const siblingTag = followingSibling.tagName.toLowerCase();
      const siblingId = followingSibling.getAttribute('id');
      
      if (siblingId && !/\d{2,}/.test(siblingId)) {
        const tag = targetElement.tagName.toLowerCase();
        enhancedXPaths.push(`//${siblingTag}[@id="${siblingId}"]/preceding-sibling::${tag}[1]`);
      }
    }
  }
  
  // Strategy 5: Combine with text content (if element has short text)
  const text = targetElement.textContent?.trim();
  if (text && text.length > 0 && text.length <= 50) {
    const tag = targetElement.tagName.toLowerCase();
    const escapedText = text.replace(/"/g, '&quot;').replace(/'/g, "&apos;");
    enhancedXPaths.push(`//${tag}[normalize-space()="${escapedText}"]`);
    enhancedXPaths.push(`//${tag}[contains(normalize-space(),"${escapedText}")]`);
    
    // With parent context
    if (parent) {
      const parentTag = parent.tagName.toLowerCase();
      enhancedXPaths.push(`//${parentTag}/${tag}[normalize-space()="${escapedText}"]`);
    }
  }
  
  // Strategy 6: Combine with attribute + text
  const attrs = Array.from(targetElement.attributes).filter(attr => 
    !UNSTABLE_ATTRIBUTES.has(attr.name) && 
    attr.value && 
    attr.value.length > 0 &&
    attr.value.length < 100
  );
  
  if (attrs.length > 0 && text && text.length > 0 && text.length <= 50) {
    const tag = targetElement.tagName.toLowerCase();
    const escapedText = text.replace(/"/g, '&quot;').replace(/'/g, "&apos;");
    const attr = attrs[0];
    enhancedXPaths.push(`//${tag}[@${attr.name}="${attr.value}" and normalize-space()="${escapedText}"]`);
  }
  
  return enhancedXPaths;
}

/**
 * Process XPath locators to ensure uniqueness
 * For non-unique XPaths, generates enhanced alternatives
 */
function processXPathLocators(
  locators: Array<{ type: string; locator: string }>,
  targetElement: Element,
  isInShadowDom: boolean,
  isLWC: boolean,
  root: Document = document
): Array<{ type: string; locator: string; isUnique?: boolean; enhancedFrom?: string }> {
  // Skip XPath processing for Shadow DOM and LWC components - preserve original logic completely
  if (isInShadowDom || isLWC) {
    console.log('⏭️ Skipping XPath processing - Shadow DOM/LWC component detected, preserving original locators');
    return locators;
  }
  
  console.log('🔍 Processing XPath locators for normal DOM element...');
  
  const processedLocators: Array<{ type: string; locator: string; isUnique?: boolean; enhancedFrom?: string }> = [];
  
  for (const locator of locators) {
    // Only process XPath locators
    if (!locator.locator.startsWith('//') && !locator.type.toLowerCase().includes('xpath')) {
      processedLocators.push({ ...locator, isUnique: true });
      continue;
    }
    
    // Validate XPath uniqueness
    const validation = validateXPathUniqueness(locator.locator, targetElement, root);
    
    if (validation.isUnique) {
      console.log(`✅ XPath is unique: ${locator.locator}`);
      processedLocators.push({ ...locator, isUnique: true });
    } else {
      console.log(`⚠️ XPath is NOT unique (${validation.count} matches): ${locator.locator}`);
      
      // Keep original but mark as non-unique
      processedLocators.push({ ...locator, isUnique: false });
      
      // Generate enhanced XPaths
      const enhancedXPaths = enhanceXPathWithContext(locator.locator, targetElement, root);
      
      console.log(`🔧 Generated ${enhancedXPaths.length} enhanced XPath alternatives`);
      
      // Validate each enhanced XPath and add unique ones
      for (const enhancedXPath of enhancedXPaths) {
        const enhancedValidation = validateXPathUniqueness(enhancedXPath, targetElement, root);
        
        if (enhancedValidation.isUnique) {
          console.log(`✅ Enhanced XPath is unique: ${enhancedXPath}`);
          processedLocators.push({
            type: `${locator.type}Enhanced`,
            locator: enhancedXPath,
            isUnique: true,
            enhancedFrom: locator.locator
          });
        } else {
          console.log(`⚠️ Enhanced XPath still not unique (${enhancedValidation.count} matches): ${enhancedXPath}`);
        }
      }
    }
  }
  
  return processedLocators;
}

// ============================================================================
// MAIN ENTRY POINT
// ============================================================================

async function browserLocatorLogic(params: BrowserLocatorParams): Promise<LocatorSaveResult> {
  const { x, y, isRightClick } = params;
  const startTime = performance.now();

  try {
    console.log('\n🚀 Starting locator generation...');
    
    // 1. Generate locators using the simplified logic
    const locatorData = await generatePlaywrightLocatorsFromPoint(x, y);
    
    if (!locatorData || !locatorData.locators || locatorData.locators.length === 0) {
      return { saved: false, error: 'No valid locators could be generated for this element' };
    }

    // 2. Get the element for UI metadata
    const element = document.elementFromPoint(x, y);
    if (!element) {
      return { saved: false, error: 'Element not found at coordinates' };
    }

    const { isLWC, componentName } = detectLWCComponent(element);
    const isInShadowDom = isShadowDomElement(element);

    // Store fingerprint globally for save operation
    (window as any).__currentFingerprint = locatorData.fingerprint;

    // 3. Build locator entries for UI display
    const locatorEntries: LocatorEntry[] = locatorData.locators.map((loc, idx) => {
      const scoreMap: Record<string, number> = {
        getByRole: 100,
        getByLabel: 95,
        dataAttribute: 90,
        title: 82,
        typeAndTitle: 83,
        name: 80,
        'name-tag': 80,
        typeAndPlaceholder: 79,
        placeholder: 78,
        ariaAutocomplete: 76,
        ariaHaspopup: 75,
        id: 75,
        'id-tag': 76,
        'parentFormIdChild': 85,
        'parentFormName': 82,
        'parentFormId': 78,
        parentForm: 70,
        lwcParent: 70,
        'typeAndName': 78,
        'typeAndId': 77,
        partialId: 65,
        lwcScoped: 60,
        // Enhanced XPath types (boosted priority due to uniqueness)
        xpathTextEnhanced: 75,
        xpathEnhanced: 70,
        xpathIdEnhanced: 72,
        xpathTagEnhanced: 68,
        xpathIndexEnhanced: 65,
        // Original XPath types
        xpath: 40,
        xpathId: 42,
        xpathIdDynamic: 35,
        xpathText: 38,
        xpathTag: 36,
        xpathIndex: 15,
        cssTag: 25,
        tagOnly: 20,
        cssNth: 18
      };
      
      let priority = scoreMap[loc.type] ?? 30;
      
      // XPaths generated by generateRobustXPaths are already validated as unique
      // Boost priority for XPath locators (they're more robust than CSS)
      if (loc.type.toLowerCase().includes('xpath')) {
        priority += 10;
      }
      
      const isSelected = true;  // Default all locators as checked
      
      return {
        id: `loc_${idx}`,
        type: loc.type,
        locator: loc.locator,
        displayValue: loc.locator,
        priority: priority,
        usedAttributes: [loc.type],
        selected: isSelected,
        isUnique: true, // All XPaths from generateRobustXPaths are unique
        isPlaywrightCompatible: true
      };
    });

    // 4. Build UI metadata
    const uiLocatorData: UILocatorData = {
      tagName: element.tagName.toLowerCase(),
      attributes: getAttributes(element),
      isInShadowDom: isShadowDomElement(element),
      isInIframe: locatorData.isFromIframe,
      iframeSrc: locatorData.iframeSrc,
      iframeId: locatorData.iframeId,
      iframeName: locatorData.iframeName || null,
      isLWC: isLWC,
      lwcComponent: componentName
    };

    // 5. Show visual feedback
    const rect = element.getBoundingClientRect();
    createHighlightBox(rect);

    // 6. Show modal and wait for user input
    const totalTime = performance.now() - startTime;
    console.log(`
╔══════════════════════════════════════════════════════╗
║           LOCATOR GENERATION SUMMARY                 ║
╚══════════════════════════════════════════════════════╝
⏱️  Generation Time: ${totalTime.toFixed(2)}ms
📍 Element: <${element.tagName.toLowerCase()}${element.id ? ` id="${element.id}"` : ''}>
✅ Final Count: ${locatorEntries.length} valid & unique locators
🏆 Top Priority: ${locatorEntries[0]?.type || 'N/A'} (score: ${locatorEntries[0]?.priority || 0})

All locators in final array have been:
  ✓ Generated from element attributes
  ✓ Validated for uniqueness (match exactly 1 element)
  ✓ Verified to point to the target element
  ✓ Scored by reliability & best practices
  ✓ Sorted by score (best first)
    `);
    let result: LocatorSaveResult;
    if(isRightClick)
      result = {
        saved: true,
        message: 'Locator generation completed via right-click. No save operation performed.',
        data: locatorData
      };
      
    else
      result = await createLocatorModal(element, locatorEntries, uiLocatorData);

    // 7. Cleanup
    removeExistingUI();

    return result;
  } catch (error: any) {
    console.error('[AccelQ Locator] Error:', error);
    removeExistingUI();
    return { saved: false, error: error.message || 'Unknown error occurred' };
  }
}

// ============================================================================
// BUNDLE EXPORT (simplified for new architecture)
// ============================================================================

export function createBrowserBundle(): string {
  return `
    // Constants
    const UNSTABLE_ATTRIBUTES = new Set([
      'class', 'style', 'ng-reflect-', 'data-reactid', '_ngcontent', '_nghost',
      'data-v-', 'data-gtm', 'data-analytics', 'data-tracking',
      'data-aura-class', 'data-aura-rendered-by', 'data-aura-rendered', 'data-rendering-service-uid',
      'aura-', 'lwc-', 'data-key', 'data-record-id', 'data-target-selection-name',
      'onclick', 'onmouseover', 'onmouseout', 'onfocus', 'onblur'
    ]);
    
    const STABLE_ATTRIBUTES = [
      'data-testid', 'data-test-id', 'data-test', 'data-cy', 'data-qa',
      'data-automation-id', 'data-id', 'data-name', 'data-label', 'data-value',
      'aria-label', 'aria-labelledby', 'aria-describedby', 'aria-controls',
      'name', 'id', 'title', 'alt', 'placeholder', 'href', 'type', 'role',
      'for', 'value', 'src'
    ];
    
    // Functions
    ${generatePlaywrightLocatorsFromPoint.toString()}
    ${isElementInShadowDOM.toString()}
    ${detectLWCComponent.toString()}
    ${escapeQuotes.toString()}
    ${getAttributes.toString()}
    ${isUnstableId.toString()}
    ${isShadowDomElement.toString()}
    ${createHighlightBox.toString()}
    ${removeExistingUI.toString()}
    ${generateLocatorName.toString()}
    ${formatName.toString()}
    ${createLocatorModal.toString()}
    ${getPriorityColor.toString()}
    ${escapeHtml.toString()}
    ${buildPlaywrightLocators.toString()}
    ${escapeGetByValue.toString()}
    ${findLabelForInput.toString()}
    ${getImplicitRole.toString()}
    ${generateRobustXPaths.toString()}
    ${validateXPathUniqueness.toString()}
    ${enhanceXPathWithContext.toString()}
    ${processXPathLocators.toString()}
    ${browserLocatorLogic.toString()}
    
    return browserLocatorLogic(params);
  `;
}


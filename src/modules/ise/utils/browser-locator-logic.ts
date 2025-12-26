/**
 * Browser Locator Logic v2.0
 * 
 * Robust locator generation for Playwright with support for:
 * - Regular DOM elements
 * - Shadow DOM (open and closed)  
 * - Virtual Shadow DOM
 * - iFrames (same-origin)
 * - Salesforce LWC components
 * 
 * Features:
 * - 6+ robust Playwright-compatible locators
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

interface LocatorData {
  locatorName: string;
  locators: Array<{ type: string; locator: string }>;
  isFromIframe: boolean;
  iframeSource: string;
  iframeId: string | null;
  iframeSrc: string | null;
  iframeName?: string | null;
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
  page: Page;
}

// ============================================================================
// CONSTANTS - Unstable attributes to avoid
// ============================================================================

const UNSTABLE_ATTRIBUTES = new Set([
  'class', 'style', 'ng-reflect-', 'data-reactid', '_ngcontent', '_nghost',
  'data-v-', 'data-gtm', 'data-analytics', 'data-tracking',
  'data-aura-class', 'aura-', 'lwc-', 'data-key', 'data-record-id', 'data-target-selection-name',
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

// ============================================================================
// ELEMENT DISCOVERY - Safe, non-recursive
// ============================================================================

function findElementAtPoint(x: number, y: number): { 
  element: Element | null; 
  isInShadow: boolean; 
  isInIframe: boolean; 
  iframeSrc?: string;
  iframeId?: string | null;
  iframeName?: string | null;
} {
  let element: Element | null = null;
  let isInShadow = false;
  let isInIframe = false;
  let iframeSrc: string | undefined;
  let iframeId: string | null = null;
  let iframeName: string | null = null;
  
  // Start from document
  element = document.elementFromPoint(x, y);
  if (!element) {
    return { element: null, isInShadow: false, isInIframe: false };
  }

  // Iteratively resolve through Shadow DOM and iframes (max 20 depth to prevent infinite loops)
  const maxDepth = 20;
  let depth = 0;
  let lastElement: Element | null = null;

  while (element && element !== lastElement && depth < maxDepth) {
    lastElement = element;
    depth++;

    // Check for Shadow DOM
    if (element.shadowRoot) {
      const shadowElement = element.shadowRoot.elementFromPoint(x, y);
      if (shadowElement && shadowElement !== element) {
        element = shadowElement;
        isInShadow = true;
        continue;
      }
    }

    // Check for iframe (same-origin only)
    if (element.tagName === 'IFRAME') {
      try {
        const iframe = element as HTMLIFrameElement;
        if (iframe.contentDocument) {
          const rect = iframe.getBoundingClientRect();
          const iframeX = x - rect.left;
          const iframeY = y - rect.top;
          const iframeElement = iframe.contentDocument.elementFromPoint(iframeX, iframeY);
          if (iframeElement) {
            element = iframeElement;
            isInIframe = true;
            iframeSrc = iframe.src;
            iframeId = iframe.id || null;
            iframeName = iframe.name || null;
            continue;
          }
        }
      } catch (e) {
        // Cross-origin iframe, can't access
      }
    }

    // No more shadow/iframe traversal needed
    break;
  }

  return { element, isInShadow, isInIframe, iframeSrc, iframeId, iframeName };
}

function promoteToActionable(el: Element): Element {
  if (!el) return el;

  let cur: Element | null = el;

  while (cur) {
    const tag = cur.tagName?.toLowerCase();

    // ✔ Actionable check
    if (
      tag === "button" ||
      tag === "a" ||
      cur.getAttribute("role") === "button" ||
      cur.closest("button, a") // <- SUPER IMPORTANT (covers LWC)
    ) {
      return cur.closest("button, a") || cur;
    }

    // ✔ If inside shadow → always climb via host FIRST
    const root = cur.getRootNode();
    if (root && root instanceof ShadowRoot && (root as ShadowRoot).host) {
      cur = (root as ShadowRoot).host as Element;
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

// ============================================================================
// LWC DETECTION
// ============================================================================

function detectLWCComponent(el: Element): { isLWC: boolean; componentName?: string } {
  // Check for LWC tag patterns
  const tagName = el.tagName.toLowerCase();
  
  // LWC custom elements start with c- or lightning- or have specific patterns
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

// ============================================================================
// PLAYWRIGHT COMPATIBILITY HELPERS
// ============================================================================

function makePlaywrightCompatible(locator: string, type: string): { locator: string; isCompatible: boolean } {
  // Already Playwright-compatible selectors
  if (type.startsWith('playwright-') || 
      locator.startsWith('text=') || 
      locator.startsWith('role=') || 
      locator.startsWith('label=') || 
      locator.startsWith('placeholder=') ||
      locator.startsWith('alt=') ||
      locator.startsWith('title=')) {
    return { locator, isCompatible: true };
  }
  
  // XPath needs prefix
  if (type.startsWith('xpath-') || locator.startsWith('//') || locator.startsWith('(//')) {
    if (!locator.startsWith('xpath=')) {
      return { locator: `xpath=${locator}`, isCompatible: true };
    }
    return { locator, isCompatible: true };
  }
  
  // CSS ::part() pseudo-element is NOT supported in Playwright
  if (locator.includes('::part(')) {
    return { locator, isCompatible: false };
  }
  
  // CSS selectors with invalid escaping
  if (locator.includes('\\')) {
    // Remove invalid escaping from CSS selectors
    const cleaned = locator.replace(/\\/g, '');
    return { locator: cleaned, isCompatible: true };
  }
  
  // Regular CSS selector - add css= prefix for Playwright
  if (type.startsWith('css-')) {
    // Add css= prefix if not already present
    if (!locator.startsWith('css=')) {
      return { locator: `css=${locator}`, isCompatible: true };
    }
    return { locator, isCompatible: true };
  }
  
  // Default - assume compatible
  return { locator, isCompatible: true };
}

// ============================================================================
// LOCATOR GENERATION - Playwright Compatible
// ============================================================================

function generateLocators(el: Element, isLWC: boolean): LocatorEntry[] {
  const locators: LocatorEntry[] = [];
  const usedAttributes = new Set<string>();
  let idCounter = 1;
  
  // Check if element is in Shadow DOM
  const isInShadowDOM = el.getRootNode() instanceof ShadowRoot;

  const addLocator = (
    type: string,
    locator: string,
    displayValue: string,
    priority: number,
    attrs: string[],
    forceAdd: boolean = false
  ) => {
    // Check if any attribute is already used (skip check for structural locators or if we have few locators)
    if (!forceAdd && locators.length >= 5) {
      const newAttrs = attrs.filter(a => !usedAttributes.has(a));
      if (newAttrs.length === 0 && attrs.length > 0) {
        // All attributes already used, skip this locator
        return;
      }
    }
    
    // For XPath locators, validate and fix them
    if (type.startsWith('xpath-') || locator.startsWith('//') || locator.startsWith('(/')) {
      const validation = validateAndFixXPath(locator, el);
      
      if (!validation.isValid) {
        // Skip invalid XPath
        console.log(`Skipping invalid XPath: ${locator}`);
        return;
      }
      
      if (!validation.isUnique && validation.xpath !== locator) {
        // XPath was fixed with indexing
        locator = validation.xpath;
        displayValue = validation.xpath;
        // Adjust priority - indexed XPath has lower priority
        priority = validation.priority;
      } else if (!validation.isUnique) {
        // XPath is valid but not unique and couldn't be fixed - skip or lower priority
        if (!forceAdd && locators.length >= 8) {
          console.log(`Skipping non-unique XPath: ${locator}`);
          return;
        }
        priority = Math.max(10, priority - 30);
      }
    }
    
    // For CSS selectors, validate them (but don't skip, just mark)
    let isUnique = true;
    if (type.startsWith('css-') && !type.includes('playwright')) {
      const cssValidation = validateCSSSelector(locator, el);
      
      if (!cssValidation.isValid) {
        console.log(`Invalid CSS selector: ${locator}`);
        // Don't skip CSS, just mark as not unique
        isUnique = false;
      } else {
        isUnique = cssValidation.isUnique;
        
        // Lower priority for non-unique CSS selectors
        if (!isUnique && cssValidation.matchCount > 1) {
          priority = Math.max(15, priority - (cssValidation.matchCount * 5));
        }
      }
    } else if (!type.startsWith('xpath-')) {
      // For Playwright selectors, always verify uniqueness even with forceAdd
      isUnique = verifyLocatorUniqueness(locator, type);
      
      // For role locators that are not unique, skip them even if forceAdd is true
      if (type === 'playwright-role' && !isUnique) {
        console.log(`Skipping non-unique role locator: ${locator}`);
        return;
      }
    }
    
    // For Shadow DOM and LWC, be very lenient - accept almost everything
    const shouldAdd = isUnique || 
                     forceAdd || 
                     (isLWC && locators.length < 12) || 
                     (isInShadowDOM && locators.length < 10) ||
                     locators.length < 8;
    
    if (!shouldAdd) {
      console.log(`Skipping non-unique locator: ${locator} (unique: ${isUnique}, count: ${locators.length})`);
      return;
    }
    
    // Mark attributes as used
    attrs.forEach(a => usedAttributes.add(a));
    
    // Check Playwright compatibility
    const compatibilityCheck = makePlaywrightCompatible(locator, type);
    
    locators.push({
      id: `loc_${idCounter++}`,
      type,
      locator: compatibilityCheck.locator, // Use the potentially modified locator
      displayValue,
      priority,
      usedAttributes: attrs,
      selected: true,
      isUnique,
      isPlaywrightCompatible: compatibilityCheck.isCompatible
    });
  };

  const tag = el.tagName.toLowerCase();
  const attrs = getAttributes(el);

  // ========== PRIORITY 100-95: TEXT CONTENT (HIGHEST PRIORITY) ==========
  const text = getDirectTextContent(el);
  if (text && text.length >= 2 && text.length <= 50) {
    // Playwright text selector (works in Shadow DOM)
    addLocator('playwright-text', `text="${text}"`, `text="${text}"`, 100, ['textContent'], true);
    addLocator('playwright-text-exact', `text=${JSON.stringify(text)}`, `text=${JSON.stringify(text)}`, 99, ['textContent'], true);
    
    // CSS and XPath text locators
    if (isTextElement(tag)) {
      addLocator('xpath-text', `//${tag}[normalize-space()="${text}"]`, `xpath text="${text}"`, 98, ['textContent'], true);
      addLocator('xpath-contains', `//${tag}[contains(text(), "${text}")]`, `xpath contains text`, 97, ['textContent'], true);
    }
  }

  // ========== PRIORITY 94-90: LABEL (HIGH PRIORITY for form inputs) ==========
  const labelText = getAssociatedLabel(el);
  if (labelText && labelText.length > 0 && labelText.length <= 50) {
    addLocator('playwright-label', `label="${labelText}"`, `label="${labelText}"`, 94, ['label'], true);
    
    if (attrs['id']) {
      addLocator('css-label-for', `label[for="${attrs['id']}"] ~ ${tag}`, `label[for="${attrs['id']}"]`, 93, ['label', 'id'], true);
    }
  }

  // ========== PRIORITY 96-94: PLACEHOLDER ==========
  if (attrs['placeholder'] && attrs['placeholder'].trim()) {
    addLocator('playwright-placeholder', `placeholder="${attrs['placeholder']}"`, `placeholder="${attrs['placeholder']}"`, 96, ['placeholder'], true);
    addLocator('css-placeholder', `[placeholder="${attrs['placeholder']}"]`, `[placeholder="${attrs['placeholder']}"]`, 95, ['placeholder']);
    const xpathPlaceholder = `//${tag}[@placeholder="${attrs['placeholder']}"]`;
    addLocator('xpath-placeholder', xpathPlaceholder, xpathPlaceholder, 94, ['placeholder']);
  }

  // ========== PRIORITY 86-83: TEST IDs and similar attributes ==========
  const testId = attrs['data-testid'] || attrs['data-test-id'] || attrs['data-test'] || attrs['data-cy'] || attrs['data-qa'];
  if (testId) {
    addLocator('css-testid', `[data-testid="${testId}"]`, `[data-testid="${testId}"]`, 86, ['data-testid']);
    const xpathTestid = `//*[@data-testid="${testId}"]`;
    addLocator('xpath-testid', xpathTestid, xpathTestid, 85, ['data-testid']);
  }

  // ========== PRIORITY 82-79: UNIQUE ID ==========
  if (attrs['id'] && !isUnstableId(attrs['id'])) {
    addLocator('css-id', `#${attrs['id']}`, `#${attrs['id']}`, 82, ['id']);
    const xpathId = `//*[@id="${attrs['id']}"]`;
    addLocator('xpath-id', xpathId, xpathId, 81, ['id']);
  }

  // ========== PRIORITY 78-75: OTHER UNIQUE ATTRIBUTES ==========
  // Name attribute (forms)
  if (attrs['name'] && attrs['name'].trim()) {
    addLocator('css-name', `[name="${attrs['name']}"]`, `[name="${attrs['name']}"]`, 78, ['name']);
    const xpathName = `//*[@name="${attrs['name']}"]`;
    addLocator('xpath-name', xpathName, xpathName, 77, ['name']);
    addLocator('css-tag-name', `${tag}[name="${attrs['name']}"]`, `${tag}[name="${attrs['name']}"]`, 76, ['name']);
  }

  // Alt text (Images)
  if (attrs['alt'] && attrs['alt'].trim()) {
    addLocator('playwright-alt', `alt="${attrs['alt']}"`, `alt="${attrs['alt']}"`, 75, ['alt'], true);
    addLocator('css-alt', `[alt="${attrs['alt']}"]`, `[alt="${attrs['alt']}"]`, 74, ['alt']);
    const xpathAlt = `//${tag}[@alt="${attrs['alt']}"]`;
    addLocator('xpath-alt', xpathAlt, xpathAlt, 73, ['alt']);
  }

  // Title (HIGH PRIORITY for Shadow DOM)
  if (attrs['title'] && attrs['title'].trim()) {
    const titlePriority = (isLWC || isInShadowDOM) ? 91 : 72;
    addLocator('playwright-title', `title="${attrs['title']}"`, `title="${attrs['title']}"`, titlePriority, ['title'], true);
    addLocator('css-title', `[title="${attrs['title']}"]`, `[title="${attrs['title']}"]`, titlePriority - 1, ['title']);
  }

  // Aria-label (HIGH PRIORITY for Shadow DOM)
  if (attrs['aria-label'] && attrs['aria-label'].trim()) {
    const ariaLabelPriority = (isLWC || isInShadowDOM) ? 90 : 70;
    const cssAriaLabel = `[aria-label="${attrs['aria-label']}"]`;
    addLocator('css-aria-label', cssAriaLabel, cssAriaLabel, ariaLabelPriority, ['aria-label']);
    const xpathAriaLabel = `//${tag}[@aria-label="${attrs['aria-label']}"]`;
    addLocator('xpath-aria-label', xpathAriaLabel, xpathAriaLabel, ariaLabelPriority - 1, ['aria-label']);
  }

  // Type attribute
  if (attrs['type'] && attrs['type'].trim()) {
    const cssType = `${tag}[type="${attrs['type']}"]`;
    addLocator('css-type', cssType, cssType, 68, ['type']);
    const xpathType = `//${tag}[@type="${attrs['type']}"]`;
    addLocator('xpath-type', xpathType, xpathType, 67, ['type']);
  }

  // Href (Links)
  if (attrs['href'] && attrs['href'].trim()) {
    const hrefValue = attrs['href'];
    const cssHref = `[href="${hrefValue}"]`;
    addLocator('css-href', cssHref, cssHref, 66, ['href']);
    const xpathHref = `//a[@href="${hrefValue}"]`;
    addLocator('xpath-href', xpathHref, xpathHref, 65, ['href']);
  }

  // Role + Name (Accessibility) - HIGH PRIORITY for Shadow DOM
  const role = attrs['role'] || getImplicitRole(tag, el);
  const accessibleName = getAccessibleName(el);
  const rolePriority = (isLWC || isInShadowDOM) ? 89 : 64;
  if (role && accessibleName) {
    addLocator('playwright-role-name', `role=${role}[name="${accessibleName}"]`, 
      `role=${role}[name="${accessibleName}"]`, rolePriority, ['role', 'aria-label'], true);
  }
  if (role) {
    addLocator('playwright-role', `role=${role}`, `role=${role}`, rolePriority - 1, ['role'], true);
  }

  // Value attribute (for inputs with values)
  if (attrs['value'] && attrs['value'].length > 0 && attrs['value'].length <= 50) {
    addLocator('css-value', `${tag}[value="${attrs['value']}"]`, `${tag}[value="${attrs['value']}"]`, 62, ['value']);
  }

  // ========== LWC SPECIFIC LOCATORS ==========
  if (isLWC || isInShadowDOM) {
    // LWC/Salesforce specific attributes (HIGH PRIORITY for LWC)
    if (attrs['data-target-selection-name'] && attrs['data-target-selection-name'].trim()) {
      addLocator('css-sfdc-target', `[data-target-selection-name="${attrs['data-target-selection-name']}"]`, 
        `[data-target-selection-name="${attrs['data-target-selection-name']}"]`, 95, ['data-target-selection-name'], true);
    }

    if (attrs['data-refid'] && attrs['data-refid'].trim()) {
      addLocator('css-sfdc-refid', `[data-refid="${attrs['data-refid']}"]`, 
        `[data-refid="${attrs['data-refid']}"]`, 94, ['data-refid'], true);
    }

    if (attrs['data-field-id'] && attrs['data-field-id'].trim()) {
      addLocator('css-sfdc-fieldid', `[data-field-id="${attrs['data-field-id']}"]`, 
        `[data-field-id="${attrs['data-field-id']}"]`, 93, ['data-field-id'], true);
    }
    
    if (attrs['data-component-id'] && attrs['data-component-id'].trim()) {
      addLocator('css-lwc-component-id', `[data-component-id="${attrs['data-component-id']}"]`, 
        `[data-component-id="${attrs['data-component-id']}"]`, 92, ['data-component-id'], true);
    }
    
    // Slot attribute (Shadow DOM)
    if (attrs['slot'] && attrs['slot'].trim()) {
      const cssSlot = `[slot="${attrs['slot']}"]`;
      addLocator('css-shadow-slot', cssSlot, cssSlot, 79, ['slot'], true);
      const cssSlotTag = `${tag}[slot="${attrs['slot']}"]`;
      addLocator('css-slot-tag', cssSlotTag, cssSlotTag, 78, ['slot'], true);
    }
    
    // Part attribute (Shadow DOM CSS parts)
    if (attrs['part'] && attrs['part'].trim()) {
      const cssPart = `[part="${attrs['part']}"]`;
      addLocator('css-shadow-part', cssPart, cssPart, 77, ['part'], true);
      const cssPartPseudo = `::part(${attrs['part']})`;
      addLocator('css-part-pseudo', cssPartPseudo, cssPartPseudo, 76, ['part'], true);
    }

    // Lightning/SLDS classes (very common in LWC)
    if (attrs['class']) {
      const classes = attrs['class'].split(/\s+/).filter(c => 
        c && !isUnstableClass(c) && (c.includes('slds-') || c.includes('lightning-') || c.includes('uiInput') || c.includes('uiButton'))
      );
      
      if (classes.length > 0) {
        // Single stable class
        addLocator('css-lwc-class', `.${classes[0]}`, `.${classes[0]}`, 70, ['class'], true);
        addLocator('css-lwc-tag-class', `${tag}.${classes[0]}`, `${tag}.${classes[0]}`, 69, ['class'], true);
        
        // Multiple class combinations
        if (classes.length > 1) {
          addLocator('css-lwc-multi-class', `.${classes[0]}.${classes[1]}`, 
            `.${classes[0]}.${classes[1]}`, 68, ['class'], true);
          addLocator('css-lwc-tag-multi', `${tag}.${classes[0]}.${classes[1]}`, 
            `${tag}.${classes[0]}.${classes[1]}`, 67, ['class'], true);
        }
        
        // Three classes for maximum specificity
        if (classes.length > 2) {
          addLocator('css-lwc-triple-class', `.${classes[0]}.${classes[1]}.${classes[2]}`, 
            `.${classes[0]}.${classes[1]}.${classes[2]}`, 66, ['class'], true);
        }
        
        // XPath with class
        addLocator('xpath-lwc-class', `//${tag}[contains(@class, "${classes[0]}")]`, 
          `//${tag}[contains(@class, "${classes[0]}")]`, 65, ['class'], true);
        
        // Class with other attributes for uniqueness
        if (attrs['name'] && attrs['name'].trim()) {
          addLocator('css-lwc-class-name', `.${classes[0]}[name="${attrs['name']}"]`, 
            `.${classes[0]}[name="${attrs['name']}"]`, 64, ['class', 'name'], true);
        }
        if (attrs['type'] && attrs['type'].trim()) {
          addLocator('css-lwc-class-type', `.${classes[0]}[type="${attrs['type']}"]`, 
            `.${classes[0]}[type="${attrs['type']}"]`, 63, ['class', 'type'], true);
        }
        if (attrs['placeholder'] && attrs['placeholder'].trim()) {
          addLocator('css-lwc-class-placeholder', `.${classes[0]}[placeholder="${attrs['placeholder']}"]`, 
            `.${classes[0]}[placeholder="${attrs['placeholder']}"]`, 62, ['class', 'placeholder'], true);
        }
      }
    }
    
    // LWC custom element tag names (c-*, lightning-*)
    if (tag.startsWith('c-') || tag.startsWith('lightning-')) {
      addLocator('css-lwc-tag', tag, tag, 61, ['tag'], true);
      
      // With any identifying attribute
      if (attrs['name'] && attrs['name'].trim()) {
        addLocator('css-lwc-tag-name', `${tag}[name="${attrs['name']}"]`, 
          `${tag}[name="${attrs['name']}"]`, 60, ['tag', 'name'], true);
      }
      if (attrs['data-key'] && attrs['data-key'].trim()) {
        addLocator('css-lwc-tag-key', `${tag}[data-key="${attrs['data-key']}"]`, 
          `${tag}[data-key="${attrs['data-key']}"]`, 59, ['tag', 'data-key'], true);
      }
      if (attrs['value'] && attrs['value'].trim()) {
        addLocator('css-lwc-tag-value', `${tag}[value="${attrs['value']}"]`, 
          `${tag}[value="${attrs['value']}"]`, 58, ['tag', 'value'], true);
      }
    }
    
    // Shadow DOM parent relationships
    const parent = el.parentElement;
    if (parent) {
      const parentTag = parent.tagName.toLowerCase();
      const parentClasses = parent.className ? parent.className.toString().split(/\s+/)
        .filter(c => c && !isUnstableClass(c) && (c.includes('slds-') || c.includes('lightning-')))[0] : null;
      
      if (parentClasses) {
        // Parent class + child tag
        addLocator('css-lwc-parent-child', `.${parentClasses} > ${tag}`, 
          `.${parentClasses} > ${tag}`, 57, ['parent-child'], true);
        
        // Parent class + child with name
        if (attrs['name']) {
          addLocator('css-lwc-parent-name', `.${parentClasses} ${tag}[name="${attrs['name']}"]`, 
            `.${parentClasses} ${tag}[name]`, 56, ['parent-child', 'name'], true);
        }
        
        // Parent class + child with placeholder
        if (attrs['placeholder']) {
          addLocator('css-lwc-parent-placeholder', `.${parentClasses} ${tag}[placeholder="${attrs['placeholder']}"]`, 
            `.${parentClasses} ${tag}[placeholder]`, 55, ['parent-child', 'placeholder'], true);
        }
        
        // Parent class + child class
        if (attrs['class']) {
          const childClasses = attrs['class'].split(/\s+/).filter(c => 
            c && !isUnstableClass(c) && (c.includes('slds-') || c.includes('lightning-')))[0];
          if (childClasses) {
            addLocator('css-lwc-parent-child-class', `.${parentClasses} .${childClasses}`, 
              `.${parentClasses} .${childClasses}`, 54, ['parent-child', 'class'], true);
          }
        }
      }
      
      // Custom LWC parent tag
      if (parentTag.startsWith('c-') || parentTag.startsWith('lightning-')) {
        addLocator('css-lwc-parent-tag', `${parentTag} > ${tag}`, 
          `${parentTag} > ${tag}`, 53, ['parent-child'], true);
        
        if (attrs['name']) {
          addLocator('css-lwc-parent-tag-name', `${parentTag} ${tag}[name="${attrs['name']}"]`, 
            `${parentTag} ${tag}[name]`, 52, ['parent-child', 'name'], true);
        }
      }
    }
    
    // Additional LWC data attributes
    const lwcAttrs = ['data-key', 'data-aura-rendered-by', 'data-record-id', 'data-element-id', 'data-binding'];
    for (const attr of lwcAttrs) {
      if (attrs[attr]) {
        addLocator(`css-lwc-${attr}`, `[${attr}="${attrs[attr]}"]`, 
          `[${attr}]`, 51, [attr], true);
        addLocator(`css-lwc-tag-${attr}`, `${tag}[${attr}="${attrs[attr]}"]`, 
          `${tag}[${attr}]`, 50, [attr], true);
      }
    }
  }

  // ========== PRIORITY 65-63: Class-based CSS Selector ==========
  if (attrs['class']) {
    const classes = attrs['class'].split(/\s+/).filter(c => 
      c && !isUnstableClass(c) && c.length > 2
    );
    if (classes.length > 0) {
      // Single class
      const singleClass = `${tag}.${classes[0]}`;
      addLocator('css-class', singleClass, singleClass, 65, ['class']);
      
      // Multiple classes
      if (classes.length > 1) {
        const multiClass = `${tag}.${classes.slice(0, 2).join('.')}`;
        addLocator('css-multi-class', multiClass, multiClass, 64, ['class']);
      }
      
      // XPath with class
      const xpathClass = `//${tag}[contains(@class, "${classes[0]}")]`;
      addLocator('xpath-class', xpathClass, xpathClass, 63, ['class']);
    }
  }

  // ========== PRIORITY 60: Unique CSS Selector ==========
  const uniqueCss = buildUniqueCssSelector(el);
  if (uniqueCss) {
    addLocator('css-unique', uniqueCss, uniqueCss, 60, ['cssSelector']);
  }

  // ========== PRIORITY 58-44: Parent-Child & Sibling Relationships with Text ==========
  const parent = el.parentElement;
  if (parent) {
    const parentTag = parent.tagName.toLowerCase();
    const parentClasses = parent.className ? parent.className.toString().split(/\s+/).filter(c => c && !isUnstableClass(c) && c.length > 2) : [];
    const parentId = parent.id && !isUnstableId(parent.id) ? parent.id : null;
    const parentText = getDirectTextContent(parent);
    
    // Strategy 1: Parent has text content (HIGH PRIORITY for Shadow DOM)
    if (parentText && parentText.length >= 3 && parentText.length <= 50) {
      // Playwright text + tag descendant
      addLocator('playwright-parent-text', `text="${parentText}" >> ${tag}`, 
        `text="${parentText}" >> ${tag}`, 58, ['parent-text'], true);
      
      if (attrs['name']) {
        addLocator('css-parent-text-name', `${parentTag}:has-text("${parentText}") ${tag}[name="${attrs['name']}"]`, 
          `parent text="${parentText}" + child name="${attrs['name']}"`, 57, ['parent-text', 'name'], true);
      }
    }
    
    // Strategy 2: Parent has ID
    if (parentId) {
      const parentChild = `#${parentId} > ${tag}`;
      addLocator('css-parent-id-child', parentChild, parentChild, 56, ['parent-child'], true);
      
      if (attrs['name']) {
        addLocator('css-parent-id-child-name', `#${parentId} > ${tag}[name="${attrs['name']}"]`, 
          `#${parentId} > ${tag}[name="${attrs['name']}"]`, 55, ['parent-child', 'name'], true);
      }
      if (attrs['placeholder']) {
        addLocator('css-parent-id-placeholder', `#${parentId} ${tag}[placeholder="${attrs['placeholder']}"]`, 
          `#${parentId} ${tag}[placeholder="${attrs['placeholder']}"]`, 54, ['parent-child', 'placeholder'], true);
      }
    }
    
    // Strategy 3: Parent has stable class + child has identifying attribute
    if (parentClasses.length > 0) {
      if (attrs['name']) {
        const parentChild = `.${parentClasses[0]} > ${tag}[name="${attrs['name']}"]`;
        addLocator('css-parent-class-name', parentChild, parentChild, 53, ['parent-child', 'name'], true);
      }
      if (attrs['type']) {
        const parentChild = `.${parentClasses[0]} > ${tag}[type="${attrs['type']}"]`;
        addLocator('css-parent-class-type', parentChild, parentChild, 52, ['parent-child', 'type'], true);
      }
      if (attrs['placeholder']) {
        const parentChild = `.${parentClasses[0]} ${tag}[placeholder="${attrs['placeholder']}"]`;
        addLocator('css-parent-class-placeholder', parentChild, parentChild, 51, ['parent-child', 'placeholder'], true);
      }
    }
    
    // Strategy 4: Sibling with text content (HIGH PRIORITY)
    const prevSibling = el.previousElementSibling;
    if (prevSibling) {
      const sibText = getDirectTextContent(prevSibling);
      const sibId = prevSibling.id && !isUnstableId(prevSibling.id) ? prevSibling.id : null;
      const sibClasses = prevSibling.className ? prevSibling.className.toString().split(/\s+/).filter(c => c && !isUnstableClass(c))[0] : null;
      const sibTag = prevSibling.tagName.toLowerCase();
      
      // Sibling has text
      if (sibText && sibText.length >= 3 && sibText.length <= 50) {
        addLocator('playwright-sibling-text', `text="${sibText}" ~ ${tag}`, 
          `sibling text="${sibText}" ~ ${tag}`, 50, ['sibling-text'], true);
        
        if (attrs['name']) {
          addLocator('css-sibling-text-name', `${sibTag}:has-text("${sibText}") + ${tag}[name="${attrs['name']}"]`, 
            `sibling text="${sibText}" + name="${attrs['name']}"`, 49, ['sibling-text', 'name'], true);
        }
      }
      
      // Sibling has ID
      if (sibId) {
        addLocator('css-sibling-id', `#${sibId} + ${tag}`, `#${sibId} + ${tag}`, 48, ['sibling'], true);
        
        if (attrs['name']) {
          addLocator('css-sibling-id-name', `#${sibId} + ${tag}[name="${attrs['name']}"]`, 
            `#${sibId} + ${tag}[name="${attrs['name']}"]`, 47, ['sibling', 'name'], true);
        }
      }
      
      // Sibling has stable class
      if (sibClasses && attrs['name']) {
        addLocator('css-sibling-class-name', `.${sibClasses} + ${tag}[name="${attrs['name']}"]`, 
          `.${sibClasses} + ${tag}[name="${attrs['name']}"]`, 46, ['sibling', 'name'], true);
      }
    }
    
    // Strategy 5: Grandparent with text
    const grandParent = parent.parentElement;
    if (grandParent) {
      const gpTag = grandParent.tagName.toLowerCase();
      const gpId = grandParent.id && !isUnstableId(grandParent.id) ? grandParent.id : null;
      const gpClasses = grandParent.className ? grandParent.className.toString().split(/\s+/).filter(c => c && !isUnstableClass(c))[0] : null;
      const gpText = getDirectTextContent(grandParent);
      
      // Grandparent has text
      if (gpText && gpText.length >= 3 && gpText.length <= 50 && attrs['name']) {
        addLocator('playwright-gp-text', `text="${gpText}" >> ${tag}[name="${attrs['name']}"]`, 
          `grandparent text="${gpText}" >> child name="${attrs['name']}"`, 45, ['gp-text', 'name'], true);
      }
      
      // Grandparent ID + descendant
      if (gpId && attrs['name']) {
        addLocator('css-gp-id-name', `#${gpId} ${tag}[name="${attrs['name']}"]`, 
          `#${gpId} ${tag}[name="${attrs['name']}"]`, 44, ['grandparent', 'name'], true);
      }
      
      // Grandparent class + parent class + child
      if (gpClasses && parentClasses.length > 0 && attrs['name']) {
        addLocator('css-gp-p-name', `.${gpClasses} .${parentClasses[0]} ${tag}[name="${attrs['name']}"]`, 
          `.${gpClasses} .${parentClasses[0]} ${tag}[name="${attrs['name']}"]`, 43, ['grandparent', 'name'], true);
      }
      
      // Grandparent sibling with text
      const gpSibling = grandParent.previousElementSibling || grandParent.nextElementSibling;
      if (gpSibling) {
        const gpsText = getDirectTextContent(gpSibling);
        if (gpsText && gpsText.length >= 3 && gpsText.length <= 50 && attrs['name']) {
          addLocator('playwright-gps-text', `text="${gpsText}" ~ * ${tag}[name="${attrs['name']}"]`, 
            `grandparent-sibling text="${gpsText}" ~ child`, 42, ['gps-text', 'name'], true);
        }
      }
    }
    
    // Strategy 6: Parent sibling with text
    const parentSibling = parent.previousElementSibling || parent.nextElementSibling;
    if (parentSibling) {
      const psText = getDirectTextContent(parentSibling);
      const psId = parentSibling.id && !isUnstableId(parentSibling.id) ? parentSibling.id : null;
      const psClasses = parentSibling.className ? parentSibling.className.toString().split(/\s+/).filter(c => c && !isUnstableClass(c))[0] : null;
      
      // Parent sibling has text
      if (psText && psText.length >= 3 && psText.length <= 50 && attrs['name']) {
        addLocator('playwright-ps-text', `text="${psText}" ~ ${parentTag} ${tag}[name="${attrs['name']}"]`, 
          `parent-sibling text="${psText}" ~ child`, 41, ['ps-text', 'name'], true);
      }
      
      if (psId && attrs['name']) {
        addLocator('css-parent-sibling-name', `#${psId} ~ ${parentTag} ${tag}[name="${attrs['name']}"]`, 
          `#${psId} ~ ${parentTag} ${tag}[name="${attrs['name']}"]`, 40, ['parent-sibling', 'name'], true);
      }
    }
  }

  // ========== PRIORITY 55: Attribute combinations ==========
  const stableAttrs = Object.keys(attrs).filter(k => 
    STABLE_ATTRIBUTES.includes(k) && attrs[k] && k !== 'id' && k !== 'name' && k !== 'data-testid'
  );
  if (stableAttrs.length >= 2) {
    const attrPairs = stableAttrs.slice(0, 2);
    const attrSelector = `${tag}[${attrPairs[0]}="${attrs[attrPairs[0]]}"][${attrPairs[1]}="${attrs[attrPairs[1]]}"]`;
    addLocator('css-multi-attr', attrSelector, attrSelector, 44, attrPairs);
    
    // XPath version
    const xpathMultiAttr = `//${tag}[@${attrPairs[0]}="${attrs[attrPairs[0]]}" and @${attrPairs[1]}="${attrs[attrPairs[1]]}"]`;
    addLocator('xpath-multi-attr', xpathMultiAttr, xpathMultiAttr, 43, attrPairs);
  }

  // ========== PRIORITY 42: Advanced XPath sibling-based ==========
  const advancedSiblingXPath = buildSiblingBasedXPath(el);
  if (advancedSiblingXPath) {
    addLocator('xpath-sibling-advanced', advancedSiblingXPath, advancedSiblingXPath, 42, ['sibling']);
  }

  // ========== PRIORITY 41: XPath with position ==========
  const positionXPath = buildPositionBasedXPath(el);
  if (positionXPath) {
    addLocator('xpath-position', positionXPath, positionXPath, 41, ['position']);
  }

  // ========== PRIORITY 40: Full CSS Path (Fallback) ==========
  const fullCss = buildFullCssPath(el);
  if (fullCss) {
    addLocator('css-path', fullCss, fullCss, 40, ['cssPath']);
  }

  // Sort by priority (highest first)
  locators.sort((a, b) => b.priority - a.priority);

  // For LWC/Shadow DOM, ensure we have at least 10 locators minimum
  const minLocators = isLWC ? 10 : (isInShadowDOM ? 8 : 6);
  
  // If we don't have enough unique locators, try alternative strategies
  if (locators.length < minLocators) {
    addFallbackLocators(el, locators, usedAttributes, idCounter);
  }
  
  // If still not enough, add recursive text-based locators from ancestors
  if (locators.length < minLocators) {
    addRecursiveTextLocators(el, locators, usedAttributes, idCounter, tag, attrs);
  }
  
  // If still not enough (especially for LWC/Shadow DOM), add comprehensive CSS selectors
  if ((isLWC || isInShadowDOM) && locators.length < minLocators) {
    addLWCShadowDOMSelectors(el, locators, usedAttributes, idCounter);
  }

  // Return at least minLocators, up to 20 total for better fallback options
  return locators.slice(0, Math.max(minLocators, 20));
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
  // IDs that are likely auto-generated
  return /^(ember|react|ng-|vue-|ext-|:r|:R|\d{5,}|[a-f0-9]{8,})/.test(id) ||
         /^(globalId|input-\d+|aura_iteration)/.test(id);
}

function getImplicitRole(tag: string, el: Element): string | null {
  const roleMap: Record<string, string> = {
    button: 'button',
    a: 'link',
    input: getInputRole(el as HTMLInputElement),
    select: 'combobox',
    textarea: 'textbox',
    img: 'img',
    nav: 'navigation',
    header: 'banner',
    footer: 'contentinfo',
    main: 'main',
    aside: 'complementary',
    article: 'article',
    section: 'region',
    form: 'form',
    table: 'table',
    ul: 'list',
    ol: 'list',
    li: 'listitem',
    h1: 'heading',
    h2: 'heading',
    h3: 'heading',
    h4: 'heading',
    h5: 'heading',
    h6: 'heading',
    dialog: 'dialog',
    option: 'option',
    progress: 'progressbar',
    meter: 'meter'
  };
  return roleMap[tag] || null;
}

function getInputRole(input: HTMLInputElement): string {
  const type = input.type?.toLowerCase() || 'text';
  const inputRoles: Record<string, string> = {
    checkbox: 'checkbox',
    radio: 'radio',
    range: 'slider',
    button: 'button',
    submit: 'button',
    reset: 'button',
    search: 'searchbox',
    email: 'textbox',
    tel: 'textbox',
    url: 'textbox',
    number: 'spinbutton'
  };
  return inputRoles[type] || 'textbox';
}

function getAccessibleName(el: Element): string | null {
  // Priority order for accessible name
  const ariaLabel = el.getAttribute('aria-label');
  if (ariaLabel) return ariaLabel;

  const ariaLabelledBy = el.getAttribute('aria-labelledby');
  if (ariaLabelledBy) {
    const labelEl = document.getElementById(ariaLabelledBy);
    if (labelEl) return labelEl.textContent?.trim() || null;
  }

  const tag = el.tagName.toLowerCase();
  
  // For buttons and links, use text content
  if (tag === 'button' || tag === 'a') {
    const text = getDirectTextContent(el);
    if (text && text.length <= 50) return text;
  }

  // For inputs, check value
  if (tag === 'input') {
    const input = el as HTMLInputElement;
    if (input.type === 'submit' || input.type === 'button') {
      return input.value || null;
    }
  }

  return null;
}

function getAssociatedLabel(el: Element): string | null {
  const ariaLabelledBy = el.getAttribute('aria-labelledby');
  if (ariaLabelledBy) {
    const labelEl = document.getElementById(ariaLabelledBy);
    if (labelEl) return labelEl.textContent?.trim() || null;
  }

  const id = el.getAttribute('id');
  if (id) {
    const label = document.querySelector(`label[for="${id}"]`);
    if (label) return label.textContent?.trim() || null;
  }

  const parentLabel = el.closest('label');
  if (parentLabel) {
    // Get label text excluding the input's own text
    const clone = parentLabel.cloneNode(true) as Element;
    clone.querySelectorAll('input, select, textarea').forEach(input => input.remove());
    return clone.textContent?.trim() || null;
  }

  return null;
}

function getDirectTextContent(el: Element): string | null {
  // Get only direct text, not nested element text
  let text = '';
  for (const node of Array.from(el.childNodes)) {
    if (node.nodeType === Node.TEXT_NODE) {
      text += node.textContent;
    }
  }
  text = text.trim();
  
  // If no direct text, get all text but only if element has no complex children
  if (!text) {
    const hasComplexChildren = el.querySelector('div, p, span, button, a, input');
    if (!hasComplexChildren) {
      text = el.textContent?.trim() || '';
    }
  }
  
  return text || null;
}

function isTextElement(tag: string): boolean {
  return ['button', 'a', 'span', 'p', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 
          'label', 'li', 'td', 'th', 'option', 'legend', 'caption', 'dt', 'dd'].includes(tag);
}

function buildUniqueCssSelector(el: Element): string | null {
  const tag = el.tagName.toLowerCase();
  const attrs = getAttributes(el);
  
  // Try ID first
  if (attrs['id'] && !isUnstableId(attrs['id'])) {
    const selector = `#${CSS.escape(attrs['id'])}`;
    if (isUniqueSelector(selector)) return selector;
  }

  // Try stable data attributes
  for (const attr of STABLE_ATTRIBUTES) {
    if (attrs[attr] && attr !== 'id' && attr !== 'class') {
      const selector = `${tag}[${attr}="${CSS.escape(attrs[attr])}"]`;
      if (isUniqueSelector(selector)) return selector;
    }
  }

  // Try class-based if classes look stable
  if (attrs['class']) {
    const classes = attrs['class'].split(/\s+/).filter(c => 
      c && !isUnstableClass(c) && c.length > 2
    );
    if (classes.length > 0) {
      const selector = `${tag}.${classes.slice(0, 2).map(c => CSS.escape(c)).join('.')}`;
      if (isUniqueSelector(selector)) return selector;
    }
  }

  return null;
}

function isUnstableClass(className: string): boolean {
  return /^(ng-|_|jsx-|css-|sc-|emotion-|MuiBox|MuiButton|makeStyles|jss\d|v-|vue-|ember-|ext-x-|x-)/i.test(className) ||
         /^[a-z]{1,2}\d{3,}/i.test(className) ||  // Short prefix + numbers like a123
         /^[a-f0-9]{6,}$/i.test(className);  // Hash-like class
}

function isUniqueSelector(selector: string): boolean {
  try {
    return document.querySelectorAll(selector).length === 1;
  } catch {
    return false;
  }
}

function validateAndFixXPath(xpath: string, targetElement: Element): { xpath: string; isValid: boolean; isUnique: boolean; priority: number } {
  try {
    // Test if XPath is valid by trying to evaluate it
    const result = document.evaluate(
      xpath,
      document,
      null,
      XPathResult.ORDERED_NODE_SNAPSHOT_TYPE,
      null
    );
    
    const matchCount = result.snapshotLength;
    
    // XPath is invalid - no matches found
    if (matchCount === 0) {
      return { xpath, isValid: false, isUnique: false, priority: 0 };
    }
    
    // Check if target element is in the results
    let targetFound = false;
    let targetIndex = -1;
    for (let i = 0; i < matchCount; i++) {
      if (result.snapshotItem(i) === targetElement) {
        targetFound = true;
        targetIndex = i;
        break;
      }
    }
    
    // XPath doesn't match the target element
    if (!targetFound) {
      return { xpath, isValid: false, isUnique: false, priority: 0 };
    }
    
    // Perfect - unique match
    if (matchCount === 1) {
      return { xpath, isValid: true, isUnique: true, priority: 70 };
    }
    
    // Multiple matches - add index to make it unique
    const indexedXPath = `(${xpath})[${targetIndex + 1}]`;
    
    // Verify indexed XPath works
    const indexedResult = document.evaluate(
      indexedXPath,
      document,
      null,
      XPathResult.FIRST_ORDERED_NODE_TYPE,
      null
    );
    
    if (indexedResult.singleNodeValue === targetElement) {
      // Indexed XPath works but has lower priority
      return { 
        xpath: indexedXPath, 
        isValid: true, 
        isUnique: true, 
        priority: Math.max(20, 40 - matchCount) // Lower priority based on match count
      };
    }
    
    // Fallback - not unique and couldn't fix
    return { xpath, isValid: true, isUnique: false, priority: 10 };
    
  } catch (error) {
    // Invalid XPath syntax
    return { xpath, isValid: false, isUnique: false, priority: 0 };
  }
}

function validateCSSSelector(selector: string, targetElement: Element): { selector: string; isValid: boolean; isUnique: boolean; matchCount: number } {
  try {
    // Try to query the selector in regular DOM
    let matches: NodeListOf<Element>;
    let matchCount = 0;
    let targetFound = false;
    
    try {
      matches = document.querySelectorAll(selector);
      matchCount = matches.length;
      
      // Check if target is in regular DOM matches
      for (let i = 0; i < matches.length; i++) {
        if (matches[i] === targetElement) {
          targetFound = true;
          break;
        }
      }
    } catch (e) {
      // Invalid selector or Shadow DOM specific
      // Try searching in Shadow DOM
      const allElements = getAllElementsIncludingShadowDOM(document.body);
      const shadowMatches = allElements.filter(el => {
        try {
          // Try to match the element against the selector pattern
          if (selector.includes('[')) {
            // Attribute selector
            const attrMatches = selector.matchAll(/\[([^=\]]+)(?:=["']?([^"\]]+)["']?)?\]/g);
            for (const match of attrMatches) {
              const [, attrName, attrValue] = match;
              if (attrValue) {
                if (el.getAttribute(attrName) !== attrValue) return false;
              } else {
                if (!el.hasAttribute(attrName)) return false;
              }
            }
          }
          
          // Tag name check
          const tagMatch = selector.match(/^([a-z][\w-]*)/);
          if (tagMatch && el.tagName.toLowerCase() !== tagMatch[1]) {
            return false;
          }
          
          // Class check
          const classMatches = selector.match(/\.([\w-]+)/g);
          if (classMatches) {
            for (const cls of classMatches) {
              if (!el.classList.contains(cls.substring(1))) return false;
            }
          }
          
          // ID check
          const idMatch = selector.match(/#([\w-]+)/);
          if (idMatch && el.id !== idMatch[1]) {
            return false;
          }
          
          return true;
        } catch {
          return false;
        }
      });
      
      matchCount = shadowMatches.length;
      targetFound = shadowMatches.includes(targetElement);
    }
    
    // Selector doesn't match target element
    if (!targetFound) {
      return { selector, isValid: false, isUnique: false, matchCount: 0 };
    }
    
    // Perfect - unique match
    if (matchCount === 1) {
      return { selector, isValid: true, isUnique: true, matchCount: 1 };
    }
    
    // Multiple matches but valid
    return { selector, isValid: true, isUnique: false, matchCount };
    
  } catch (error) {
    // Invalid CSS selector
    return { selector, isValid: false, isUnique: false, matchCount: 0 };
  }
}

function verifyLocatorUniqueness(locator: string, type: string): boolean {
  try {
    // For Playwright text/label/placeholder/alt/title that use >>, accept them
    if (locator.includes('>>') || locator.includes(':has-text(') || locator.includes(' ~ ')) {
      // These are complex Playwright selectors - accept them
      return true;
    }
    
    // For ::part() selectors (Shadow DOM CSS parts)
    if (locator.includes('::part(')) {
      return true;
    }
    
    // For simple Playwright selectors, try to verify
    if (locator.startsWith('text=')) {
      const textValue = locator.substring(5).replace(/^["']|["']$/g, '');
      // Search in both regular DOM and Shadow DOM
      const allElements = getAllElementsIncludingShadowDOM(document.body);
      const matches = allElements.filter(el => {
        const text = el.textContent?.trim();
        return text === textValue;
      });
      return matches.length <= 3; // Allow up to 3 for Shadow DOM
    }
    
    if (locator.startsWith('role=')) {
      // Parse role selector: role=button or role=button[name="Submit"]
      const match = locator.match(/^role=([^\[]+)(\[name=["']([^"']+)["']\])?/);
      if (match) {
        const roleValue = match[1];
        const nameValue = match[3];
        const allElements = getAllElementsIncludingShadowDOM(document.body);
        
        // Check both explicit role attributes and implicit roles
        const elements = allElements.filter(el => {
          const explicitRole = el.getAttribute('role');
          if (explicitRole === roleValue) return true;
          
          // Check implicit role
          const tag = el.tagName.toLowerCase();
          if (roleValue === 'button' && (tag === 'button' || (tag === 'input' && el.getAttribute('type') === 'button'))) return true;
          if (roleValue === 'link' && tag === 'a') return true;
          if (roleValue === 'textbox' && (tag === 'input' || tag === 'textarea')) return true;
          if (roleValue === 'checkbox' && tag === 'input' && el.getAttribute('type') === 'checkbox') return true;
          
          return false;
        });
        
        if (nameValue) {
          const filtered = elements.filter(el => {
            const ariaLabel = el.getAttribute('aria-label') || el.getAttribute('title') || el.textContent?.trim();
            return ariaLabel === nameValue;
          });
          return filtered.length === 1; // Must be unique for name-based role
        }
        
        // For plain role selectors, must be unique (stricter check)
        return elements.length === 1;
      }
      return false;
    }
    
    if (locator.startsWith('placeholder=') || locator.startsWith('label=') || 
        locator.startsWith('alt=') || locator.startsWith('title=')) {
      // These work in Shadow DOM, accept them
      return true;
    }
    
    // For XPath locators
    if (locator.startsWith('xpath=') || locator.startsWith('//') || locator.startsWith('//*')) {
      const xpathExpr = locator.replace('xpath=', '');
      const result = document.evaluate(
        xpathExpr,
        document,
        null,
        XPathResult.ORDERED_NODE_SNAPSHOT_TYPE,
        null
      );
      // For Shadow DOM, be more lenient
      return result.snapshotLength <= 3;
    }
    
    // Check if this is a Shadow DOM specific selector
    const isShadowDOMSelector = locator.includes('lightning-') || 
                                 locator.includes('[slot=') || 
                                 locator.includes('[data-target-selection-name') ||
                                 locator.includes('[data-refid') ||
                                 locator.includes('[data-component-id') ||
                                 locator.includes('.slds-') ||
                                 locator.includes('[part=') ||
                                 locator.startsWith('c-');
    
    // For CSS selectors - try to query in both regular and Shadow DOM
    let matches = 0;
    
    // Try regular DOM first
    try {
      const regularMatches = document.querySelectorAll(locator);
      matches = regularMatches.length;
    } catch (e) {
      // Invalid CSS selector or Shadow DOM specific
      if (isShadowDOMSelector) {
        // Try finding in Shadow DOM
        const allElements = getAllElementsIncludingShadowDOM(document.body);
        matches = allElements.filter(el => {
          try {
            // Check if element matches the selector pattern
            if (locator.startsWith('#')) {
              return el.id === locator.substring(1);
            }
            if (locator.startsWith('.')) {
              return el.classList.contains(locator.substring(1));
            }
            if (locator.startsWith('[')) {
              const attrMatch = locator.match(/\[([^=\]]+)(?:="?([^"\]]*)"?)?\]/);
              if (attrMatch) {
                const [, attrName, attrValue] = attrMatch;
                if (attrValue) {
                  return el.getAttribute(attrName) === attrValue;
                }
                return el.hasAttribute(attrName);
              }
            }
            // Tag name match
            return el.tagName.toLowerCase() === locator.toLowerCase();
          } catch {
            return false;
          }
        }).length;
      }
    }
    
    // Perfect uniqueness
    if (matches === 1) return true;
    
    // If not found in regular DOM, might be in Shadow DOM - accept it
    if (matches === 0) return true;
    
    // For Shadow DOM selectors, be more lenient (elements might be in different shadow roots)
    if (isShadowDOMSelector && matches <= 5) {
      return true;
    }
    
    // Regular DOM must be unique
    return false;
  } catch (e) {
    // If evaluation fails, accept it (might be Shadow DOM specific)
    return true;
  }
}

// Helper function to get all elements including Shadow DOM
function getAllElementsIncludingShadowDOM(root: Element | Document): Element[] {
  const elements: Element[] = [];
  
  function traverse(node: Element | Document) {
    if (node instanceof Element) {
      elements.push(node);
      
      // Check for Shadow DOM
      if (node.shadowRoot) {
        traverse(node.shadowRoot as any);
      }
    }
    
    // Traverse children
    const children = node.children || (node as any).querySelectorAll('*');
    for (let i = 0; i < children.length; i++) {
      traverse(children[i]);
    }
  }
  
  traverse(root);
  return elements;
}

function addFallbackLocators(
  el: Element,
  locators: LocatorEntry[],
  usedAttributes: Set<string>,
  startId: number
): void {
  const tag = el.tagName.toLowerCase();
  const attrs = getAttributes(el);
  
  // Try href for links
  if (tag === 'a' && attrs['href'] && !usedAttributes.has('href')) {
    const href = attrs['href'];
    const hrefLocator = `a[href="${href}"]`;
    if (verifyLocatorUniqueness(hrefLocator, 'css')) {
      locators.push({
        id: `loc_${startId++}`,
        type: 'href',
        locator: hrefLocator,
        displayValue: hrefLocator,
        priority: 68,
        usedAttributes: ['href'],
        selected: true,
        isUnique: true
      });
      usedAttributes.add('href');
    }
  }
  
  // Try src for images/iframes
  if ((tag === 'img' || tag === 'iframe') && attrs['src'] && !usedAttributes.has('src')) {
    const src = attrs['src'];
    const srcLocator = `${tag}[src="${src}"]`;
    if (verifyLocatorUniqueness(srcLocator, 'css')) {
      locators.push({
        id: `loc_${startId++}`,
        type: 'src',
        locator: srcLocator,
        displayValue: srcLocator,
        priority: 67,
        usedAttributes: ['src'],
        selected: true,
        isUnique: true
      });
      usedAttributes.add('src');
    }
  }
  
  // Try value for inputs
  if (tag === 'input' && attrs['value'] && !usedAttributes.has('value')) {
    const value = attrs['value'];
    const valueLocator = `input[value="${value}"]`;
    if (verifyLocatorUniqueness(valueLocator, 'css')) {
      locators.push({
        id: `loc_${startId++}`,
        type: 'value',
        locator: valueLocator,
        displayValue: valueLocator,
        priority: 66,
        usedAttributes: ['value'],
        selected: true,
        isUnique: true
      });
      usedAttributes.add('value');
    }
  }
  
  // Try sibling-based XPath
  const siblingXPath = buildSiblingBasedXPath(el);
  if (siblingXPath && !usedAttributes.has('sibling')) {
    if (verifyLocatorUniqueness(siblingXPath, 'xpath')) {
      locators.push({
        id: `loc_${startId++}`,
        type: 'xpath-sibling',
        locator: siblingXPath,
        displayValue: siblingXPath,
        priority: 48,
        usedAttributes: ['sibling'],
        selected: true,
        isUnique: true
      });
      usedAttributes.add('sibling');
    }
  }
}

function addRecursiveTextLocators(
  el: Element,
  locators: LocatorEntry[],
  usedAttributes: Set<string>,
  startId: number,
  tag: string,
  attrs: Record<string, string>
): void {
  // Recursively search ancestors for text content and create locators
  let ancestor: Element | null = el.parentElement;
  let depth = 0;
  const maxDepth = 5;
  
  while (ancestor && depth < maxDepth && locators.length < 12) {
    const ancestorText = getDirectTextContent(ancestor);
    const ancestorTag = ancestor.tagName.toLowerCase();
    const ancestorId = ancestor.id && !isUnstableId(ancestor.id) ? ancestor.id : null;
    const ancestorClasses = ancestor.className ? ancestor.className.toString().split(/\s+/).filter(c => c && !isUnstableClass(c))[0] : null;
    
    // Strategy 1: Ancestor with text + child tag
    if (ancestorText && ancestorText.length >= 3 && ancestorText.length <= 60) {
      const textLocator = `text="${ancestorText}" >> ${tag}`;
      if (!usedAttributes.has(`text-depth-${depth}`)) {
        locators.push({
          id: `loc_${startId++}`,
          type: `playwright-ancestor-text-${depth}`,
          locator: textLocator,
          displayValue: `ancestor[${depth}] text="${ancestorText}" >> ${tag}`,
          priority: 35 - depth,
          usedAttributes: [`text-depth-${depth}`],
          selected: true,
          isUnique: true
        });
        usedAttributes.add(`text-depth-${depth}`);
      }
      
      // With name attribute
      if (attrs['name']) {
        const textNameLocator = `text="${ancestorText}" >> ${tag}[name="${attrs['name']}"]`;
        locators.push({
          id: `loc_${startId++}`,
          type: `playwright-ancestor-text-name-${depth}`,
          locator: textNameLocator,
          displayValue: `ancestor[${depth}] text >> name`,
          priority: 34 - depth,
          usedAttributes: [`text-name-depth-${depth}`],
          selected: true,
          isUnique: true
        });
      }
      
      // With placeholder
      if (attrs['placeholder']) {
        const textPlaceholderLocator = `text="${ancestorText}" >> ${tag}[placeholder="${attrs['placeholder']}"]`;
        locators.push({
          id: `loc_${startId++}`,
          type: `playwright-ancestor-text-placeholder-${depth}`,
          locator: textPlaceholderLocator,
          displayValue: `ancestor[${depth}] text >> placeholder`,
          priority: 33 - depth,
          usedAttributes: [`text-placeholder-depth-${depth}`],
          selected: true,
          isUnique: true
        });
      }
    }
    
    // Strategy 2: Ancestor ID + descendant with attribute
    if (ancestorId && attrs['name']) {
      const idNameLocator = `#${ancestorId} ${tag}[name="${attrs['name']}"]`;
      locators.push({
        id: `loc_${startId++}`,
        type: `css-ancestor-id-name-${depth}`,
        locator: idNameLocator,
        displayValue: `ancestor[${depth}] #${ancestorId} >> name`,
        priority: 32 - depth,
        usedAttributes: [`id-name-depth-${depth}`],
        selected: true,
        isUnique: verifyLocatorUniqueness(idNameLocator, 'css')
      });
    }
    
    // Strategy 3: Ancestor class + descendant
    if (ancestorClasses && (attrs['name'] || attrs['placeholder'] || attrs['type'])) {
      const attrKey = attrs['name'] ? 'name' : (attrs['placeholder'] ? 'placeholder' : 'type');
      const attrValue = attrs[attrKey];
      const classAttrLocator = `.${ancestorClasses} ${tag}[${attrKey}="${attrValue}"]`;
      locators.push({
        id: `loc_${startId++}`,
        type: `css-ancestor-class-${attrKey}-${depth}`,
        locator: classAttrLocator,
        displayValue: `ancestor[${depth}] .${ancestorClasses} >> ${attrKey}`,
        priority: 31 - depth,
        usedAttributes: [`class-${attrKey}-depth-${depth}`],
        selected: true,
        isUnique: verifyLocatorUniqueness(classAttrLocator, 'css')
      });
    }
    
    // Check ancestor's siblings for text
    const ancestorSibling = ancestor.previousElementSibling || ancestor.nextElementSibling;
    if (ancestorSibling && locators.length < 12) {
      const siblingText = getDirectTextContent(ancestorSibling);
      if (siblingText && siblingText.length >= 3 && siblingText.length <= 60 && attrs['name']) {
        const sibTextLocator = `text="${siblingText}" ~ ${ancestorTag} ${tag}[name="${attrs['name']}"]`;
        locators.push({
          id: `loc_${startId++}`,
          type: `playwright-ancestor-sibling-text-${depth}`,
          locator: sibTextLocator,
          displayValue: `ancestor[${depth}] sibling text >> child`,
          priority: 30 - depth,
          usedAttributes: [`sib-text-depth-${depth}`],
          selected: true,
          isUnique: true
        });
      }
    }
    
    ancestor = ancestor.parentElement;
    depth++;
  }
}

function addLWCShadowDOMSelectors(
  el: Element,
  locators: LocatorEntry[],
  usedAttributes: Set<string>,
  startId: number
): void {
  const tag = el.tagName.toLowerCase();
  const attrs = getAttributes(el);
  
  // Additional strategies for LWC/Shadow DOM with maximum CSS selector variations
  
  // Strategy 1: nth-child/nth-of-type selectors with parent context
  const parent = el.parentElement;
  if (parent) {
    const parentTag = parent.tagName.toLowerCase();
    const siblings = Array.from(parent.children);
    const nthChild = siblings.indexOf(el) + 1;
    const sameTags = siblings.filter(s => s.tagName.toLowerCase() === tag);
    const nthOfType = sameTags.indexOf(el) + 1;
    
    if (parentTag.startsWith('c-') || parentTag.startsWith('lightning-') || parent.className?.includes('slds-')) {
      // nth-child with LWC parent
      const parentId = parent.id && !isUnstableId(parent.id) ? `#${parent.id}` : parentTag;
      locators.push({
        id: `loc_${startId++}`,
        type: 'css-lwc-nth-child',
        locator: `${parentId} > ${tag}:nth-child(${nthChild})`,
        displayValue: `${parentId} > ${tag}:nth-child(${nthChild})`,
        priority: 48,
        usedAttributes: ['nth-child'],
        selected: true,
        isUnique: verifyLocatorUniqueness(`${parentId} > ${tag}:nth-child(${nthChild})`, 'css')
      });
      
      // nth-of-type with LWC parent
      if (sameTags.length > 1) {
        locators.push({
          id: `loc_${startId++}`,
          type: 'css-lwc-nth-of-type',
          locator: `${parentId} > ${tag}:nth-of-type(${nthOfType})`,
          displayValue: `${parentId} > ${tag}:nth-of-type(${nthOfType})`,
          priority: 47,
          usedAttributes: ['nth-of-type'],
          selected: true,
          isUnique: verifyLocatorUniqueness(`${parentId} > ${tag}:nth-of-type(${nthOfType})`, 'css')
        });
      }
    }
    
    // Strategy 2: Attribute substring/prefix/suffix matches
    const subsettable = ['name', 'id', 'class', 'data-key', 'data-refid', 'data-target-selection-name'];
    for (const attr of subsettable) {
      if (attrs[attr] && attrs[attr].length > 4) {
        const value = attrs[attr];
        
        // Starts with
        const startsLoc = `${tag}[${attr}^="${value.substring(0, Math.min(8, value.length))}"]`;
        if (locators.length < 20) {
          locators.push({
            id: `loc_${startId++}`,
            type: `css-${attr}-starts`,
            locator: startsLoc,
            displayValue: `[${attr}^="..."]`,
            priority: 46,
            usedAttributes: [attr],
            selected: true,
            isUnique: verifyLocatorUniqueness(startsLoc, 'css')
          });
        }
        
        // Ends with
        const endsLoc = `${tag}[${attr}$="${value.substring(Math.max(0, value.length - 8))}"]`;
        if (locators.length < 20) {
          locators.push({
            id: `loc_${startId++}`,
            type: `css-${attr}-ends`,
            locator: endsLoc,
            displayValue: `[${attr}$="..."]`,
            priority: 45,
            usedAttributes: [attr],
            selected: true,
            isUnique: verifyLocatorUniqueness(endsLoc, 'css')
          });
        }
        
        // Contains
        const middlePart = value.substring(Math.floor(value.length / 4), Math.floor(value.length * 3 / 4));
        if (middlePart.length > 3) {
          const containsLoc = `${tag}[${attr}*="${middlePart}"]`;
          if (locators.length < 20) {
            locators.push({
              id: `loc_${startId++}`,
              type: `css-${attr}-contains`,
              locator: containsLoc,
              displayValue: `[${attr}*="..."]`,
              priority: 44,
              usedAttributes: [attr],
              selected: true,
              isUnique: verifyLocatorUniqueness(containsLoc, 'css')
            });
          }
        }
      }
    }
  }
  
  // Strategy 3: :first-child, :last-child, :only-child
  if (parent) {
    const children = Array.from(parent.children);
    if (children.indexOf(el) === 0) {
      const firstChildLoc = `${tag}:first-child`;
      locators.push({
        id: `loc_${startId++}`,
        type: 'css-first-child',
        locator: firstChildLoc,
        displayValue: firstChildLoc,
        priority: 43,
        usedAttributes: ['position'],
        selected: true,
        isUnique: verifyLocatorUniqueness(firstChildLoc, 'css')
      });
    }
    
    if (children.indexOf(el) === children.length - 1) {
      const lastChildLoc = `${tag}:last-child`;
      locators.push({
        id: `loc_${startId++}`,
        type: 'css-last-child',
        locator: lastChildLoc,
        displayValue: lastChildLoc,
        priority: 42,
        usedAttributes: ['position'],
        selected: true,
        isUnique: verifyLocatorUniqueness(lastChildLoc, 'css')
      });
    }
    
    if (children.length === 1) {
      const onlyChildLoc = `${tag}:only-child`;
      locators.push({
        id: `loc_${startId++}`,
        type: 'css-only-child',
        locator: onlyChildLoc,
        displayValue: onlyChildLoc,
        priority: 41,
        usedAttributes: ['position'],
        selected: true,
        isUnique: verifyLocatorUniqueness(onlyChildLoc, 'css')
      });
    }
  }
  
  // Strategy 4: Attribute-only selectors (no tag)
  const uniqueAttrs = ['data-target-selection-name', 'data-refid', 'data-field-id', 'data-component-id', 'slot', 'part'];
  for (const attr of uniqueAttrs) {
    if (attrs[attr] && locators.length < 20) {
      const attrOnlyLoc = `[${attr}="${attrs[attr]}"]`;
      locators.push({
        id: `loc_${startId++}`,
        type: `css-${attr}-only`,
        locator: attrOnlyLoc,
        displayValue: attrOnlyLoc,
        priority: 40,
        usedAttributes: [attr],
        selected: true,
        isUnique: verifyLocatorUniqueness(attrOnlyLoc, 'css')
      });
    }
  }
  
  // Strategy 5: Multiple attribute combinations (robust selectors)
  const combinableAttrs = Object.keys(attrs).filter(k => 
    ['name', 'type', 'placeholder', 'class', 'role', 'data-key'].includes(k) && attrs[k]
  );
  
  if (combinableAttrs.length >= 2 && locators.length < 20) {
    for (let i = 0; i < Math.min(combinableAttrs.length - 1, 3); i++) {
      const attr1 = combinableAttrs[i];
      const attr2 = combinableAttrs[i + 1];
      const comboLoc = `${tag}[${attr1}="${attrs[attr1]}"][${attr2}="${attrs[attr2]}"]`;
      locators.push({
        id: `loc_${startId++}`,
        type: 'css-multi-attr-combo',
        locator: comboLoc,
        displayValue: `${tag}[${attr1}][${attr2}]`,
        priority: 39,
        usedAttributes: [attr1, attr2],
        selected: true,
        isUnique: verifyLocatorUniqueness(comboLoc, 'css')
      });
    }
  }
  
  // Strategy 6: Deep descendant selectors with grandparent
  const grandparent = parent?.parentElement;
  if (grandparent) {
    const gpTag = grandparent.tagName.toLowerCase();
    if (gpTag.startsWith('c-') || gpTag.startsWith('lightning-')) {
      if (attrs['name']) {
        const deepLoc = `${gpTag} ${tag}[name="${attrs['name']}"]`;
        locators.push({
          id: `loc_${startId++}`,
          type: 'css-lwc-deep-descendant',
          locator: deepLoc,
          displayValue: deepLoc,
          priority: 38,
          usedAttributes: ['grandparent', 'name'],
          selected: true,
          isUnique: verifyLocatorUniqueness(deepLoc, 'css')
        });
      }
    }
  }
}

function buildPositionBasedXPath(el: Element): string | null {
  const tag = el.tagName.toLowerCase();
  const parent = el.parentElement;
  if (!parent) return null;
  
  const siblings = Array.from(parent.children).filter(c => c.tagName.toLowerCase() === tag);
  const index = siblings.indexOf(el) + 1;
  
  if (siblings.length > 1) {
    const parentPath = buildSimpleParentPath(parent);
    return `${parentPath}/${tag}[${index}]`;
  }
  
  return null;
}

function buildSiblingBasedXPath(el: Element): string | null {
  const prev = el.previousElementSibling;
  if (prev && prev.id) {
    return `//*[@id="${prev.id}"]/following-sibling::${el.tagName.toLowerCase()}[1]`;
  }
  
  const next = el.nextElementSibling;
  if (next && next.id) {
    return `//*[@id="${next.id}"]/preceding-sibling::${el.tagName.toLowerCase()}[1]`;
  }
  
  return null;
}

function buildSimpleParentPath(el: Element): string {
  if (el.id && !isUnstableId(el.id)) {
    return `//*[@id="${el.id}"]`;
  }
  
  const tag = el.tagName.toLowerCase();
  const parent = el.parentElement;
  
  if (!parent || parent === document.body) {
    return `//${tag}`;
  }
  
  const siblings = Array.from(parent.children).filter(c => c.tagName === el.tagName);
  const index = siblings.indexOf(el) + 1;
  
  return `${buildSimpleParentPath(parent)}/${tag}[${index}]`;
}

function buildFullXPath(el: Element): string {
  if (el === document.documentElement) return '/html';
  if (el === document.body) return '/html/body';
  
  const parent = el.parentElement;
  if (!parent) return `//${el.tagName.toLowerCase()}`;
  
  const siblings = Array.from(parent.children);
  const sameTag = siblings.filter(s => s.tagName === el.tagName);
  const index = sameTag.indexOf(el) + 1;
  
  return `${buildFullXPath(parent)}/${el.tagName.toLowerCase()}[${index}]`;
}

function buildIdBasedXPath(el: Element): string | null {
  // Find nearest parent with stable ID
  let current: Element | null = el;
  let depth = 0;
  const pathFromId: string[] = [];
  
  while (current && depth < 10) {
    const id = current.getAttribute('id');
    if (id && !isUnstableId(id)) {
      pathFromId.reverse();
      if (pathFromId.length === 0) {
        return `//*[@id="${id}"]`;
      }
      return `//*[@id="${id}"]/${pathFromId.join('/')}`;
    }
    
    if (current.parentElement) {
      const siblings = Array.from(current.parentElement.children).filter(
        c => c.tagName === current!.tagName
      );
      const index = siblings.indexOf(current) + 1;
      pathFromId.push(`${current.tagName.toLowerCase()}[${index}]`);
    }
    
    current = current.parentElement;
    depth++;
  }
  
  return null;
}

function buildFullCssPath(el: Element): string {
  const path: string[] = [];
  let current: Element | null = el;
  let depth = 0;
  
  while (current && current !== document.body && depth < 8) {
    const parent = current.parentElement;
    if (!parent) break;
    
    const siblings = Array.from(parent.children);
    const index = siblings.indexOf(current) + 1;
    path.unshift(`${current.tagName.toLowerCase()}:nth-child(${index})`);
    
    current = parent;
    depth++;
  }
  
  return path.join(' > ');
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
  
  const text = getDirectTextContent(el);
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

// ============================================================================
// MODAL UI - Complete Implementation
// ============================================================================

function createLocatorModal(
  el: Element,
  locators: LocatorEntry[],
  locatorData: UILocatorData
): Promise<LocatorSaveResult> {
  return new Promise((resolve) => {
    removeExistingUI();
    
    const overlay = document.createElement('div');
    overlay.id = '__accelq_modal__';
    overlay.style.cssText = `
      position: fixed !important;
      top: 0 !important;
      left: 0 !important;
      width: 100vw !important;
      height: 100vh !important;
      background: rgba(0, 0, 0, 0.6) !important;
      z-index: 2147483647 !important;
      display: flex !important;
      align-items: center !important;
      justify-content: center !important;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif !important;
    `;

    const modal = document.createElement('div');
    modal.style.cssText = `
      background: #ffffff !important;
      border-radius: 12px !important;
      box-shadow: 0 24px 48px rgba(0, 0, 0, 0.4) !important;
      width: 650px !important;
      max-height: 85vh !important;
      overflow: hidden !important;
      display: flex !important;
      flex-direction: column !important;
      color: #333333 !important;
    `;

    const suggestedName = generateLocatorName(el);
    const tag = el.tagName.toLowerCase();

    modal.innerHTML = `
      <!-- Header -->
      <div style="padding: 16px 20px; border-bottom: 1px solid #e0e0e0; display: flex; justify-content: space-between; align-items: center; background: #f5f5f5;">
        <h2 style="margin: 0; font-size: 18px; font-weight: 600; color: #333;">Save Element Locator</h2>
        <button id="__close_btn__" style="background: none; border: none; color: #666; cursor: pointer; font-size: 24px; line-height: 1;">&times;</button>
      </div>

      <!-- Content -->
      <div style="padding: 20px; overflow-y: auto; flex: 1; background: #ffffff;">
        <!-- Element Info -->
        <div style="background: #f8f9fa; border-radius: 8px; padding: 12px; margin-bottom: 16px; border: 1px solid #e0e0e0;">
          <div style="color: #0066cc; font-family: monospace; font-size: 13px;">
            &lt;${tag}${locatorData.attributes?.id ? ` id="${locatorData.attributes.id}"` : ''}${locatorData.isLWC ? ` (LWC: ${locatorData.lwcComponent})` : ''}&gt;
          </div>
          <div style="font-size: 11px; color: #666; margin-top: 6px;">
            ${locatorData.isInShadowDom ? '🌑 Shadow DOM | ' : ''}${locatorData.isInIframe ? '🖼️ IFrame | ' : ''}${locators.length} unique locators found
          </div>
        </div>

        <!-- Locator Name -->
        <div style="margin-bottom: 16px;">
          <label style="display: block; margin-bottom: 6px; font-size: 13px; color: #333; font-weight: 500;">Locator Name *</label>
          <input type="text" id="__locator_name__" value="${suggestedName}" style="
            width: 100%; box-sizing: border-box; padding: 10px 12px; border: 1px solid #ccc;
            border-radius: 6px; background: #fff; color: #333; font-size: 14px;
          " />
          <div id="__name_error__" style="color: #d32f2f; font-size: 12px; margin-top: 4px; display: none;"></div>
        </div>

        <!-- Locator Selection -->
        <div style="margin-bottom: 16px;">
          <label style="display: block; margin-bottom: 8px; font-size: 13px; color: #333; font-weight: 500;">
            Select Locators <span style="color: #666; font-weight: normal;">(Priority order, all are unique)</span>
          </label>
          <div id="__locator_list__" style="background: #f8f9fa; border-radius: 8px; max-height: 250px; overflow-y: auto; border: 1px solid #e0e0e0;">
            ${locators.map((loc, i) => `
              <label style="display: flex; align-items: flex-start; padding: 10px 12px; border-bottom: 1px solid #e0e0e0; cursor: pointer; background: ${i === 0 ? '#e3f2fd' : '#fff'};">
                <input type="checkbox" data-id="${loc.id}" ${loc.selected ? 'checked' : ''} style="margin: 3px 10px 0 0; cursor: pointer;">
                <div style="flex: 1; min-width: 0;">
                  <div style="display: flex; align-items: center; gap: 8px; margin-bottom: 4px;">
                    <span style="background: ${getPriorityColor(loc.priority)}; color: #fff; font-size: 10px; padding: 2px 6px; border-radius: 3px; font-weight: 600;">${loc.priority}</span>
                    <span style="color: #0066cc; font-size: 12px; font-weight: 500;">${loc.type}</span>
                    ${loc.isUnique ? '<span style="color: #2e7d32; font-size: 10px;">✓ Unique</span>' : ''}
                    ${loc.isPlaywrightCompatible === false ? '<span style="color: #d32f2f; font-size: 10px;">⚠ Not PW Compatible</span>' : '<span style="color: #2e7d32; font-size: 10px;">✓ PW Ready</span>'}
                  </div>
                  <div style="font-family: monospace; font-size: 12px; color: #555; word-break: break-all; background: #f5f5f5; padding: 4px 8px; border-radius: 4px;">
                    ${escapeHtml(loc.displayValue)}
                  </div>
                </div>
              </label>
            `).join('')}
          </div>
        </div>

        <!-- Custom Locator -->
        <div style="margin-bottom: 16px;">
          <label style="display: block; margin-bottom: 6px; font-size: 13px; color: #333; font-weight: 500;">Add Custom Locator</label>
          <div style="display: flex; gap: 8px;">
            <input type="text" id="__custom_locator__" placeholder='e.g., [data-custom="value"] or //div[@id="custom"]' style="
              flex: 1; padding: 10px 12px; border: 1px solid #ccc;
              border-radius: 6px; background: #fff; color: #333; font-size: 13px;
            " />
            <button id="__add_custom__" style="
              padding: 10px 16px; background: #0066cc; color: #fff; border: none;
              border-radius: 6px; cursor: pointer; font-size: 13px; white-space: nowrap; font-weight: 500;
            ">+ Add</button>
          </div>
        </div>
      </div>

      <!-- Footer -->
      <div style="padding: 16px 20px; border-top: 1px solid #e0e0e0; display: flex; justify-content: flex-end; gap: 12px; background: #f5f5f5;">
        <button id="__cancel_btn__" style="
          padding: 10px 20px; background: #fff; color: #333; border: 1px solid #ccc;
          border-radius: 6px; cursor: pointer; font-size: 14px;
        ">Cancel</button>
        <button id="__save_btn__" style="
          padding: 10px 24px; background: #0066cc; color: #fff; border: none;
          border-radius: 6px; cursor: pointer; font-size: 14px; font-weight: 500;
        ">Save Locator</button>
      </div>
    `;

    overlay.appendChild(modal);
    document.body.appendChild(overlay);

    // State
    let currentLocators = [...locators];
    let customCounter = 100;

    // Event Handlers
    const closeModal = () => {
      removeExistingUI();
    };

    const getSelectedLocators = (): LocatorEntry[] => {
      const checkboxes = document.querySelectorAll('#__locator_list__ input[type="checkbox"]');
      const selectedIds = new Set<string>();
      checkboxes.forEach((cb: any) => {
        if (cb.checked) selectedIds.add(cb.dataset.id);
      });
      return currentLocators.filter(l => selectedIds.has(l.id));
    };

    // Close button
    document.getElementById('__close_btn__')?.addEventListener('click', () => {
      closeModal();
      resolve({ saved: false, cancelled: true, message: 'User closed modal' });
    });

    // Cancel button
    document.getElementById('__cancel_btn__')?.addEventListener('click', () => {
      closeModal();
      resolve({ saved: false, cancelled: true, message: 'User cancelled' });
    });

    // Overlay click
    overlay.addEventListener('click', (e) => {
      if (e.target === overlay) {
        closeModal();
        resolve({ saved: false, cancelled: true, message: 'User clicked outside' });
      }
    });

    // Add custom locator
    document.getElementById('__add_custom__')?.addEventListener('click', () => {
      const input = document.getElementById('__custom_locator__') as HTMLInputElement;
      const value = input.value.trim();
      if (!value) return;

      const newLocator: LocatorEntry = {
        id: `custom_${customCounter++}`,
        type: 'custom',
        locator: value,
        displayValue: value,
        priority: 55,
        usedAttributes: ['custom'],
        isCustom: true,
        selected: true,
        isUnique: verifyLocatorUniqueness(value, 'custom')
      };

      currentLocators.push(newLocator);
      
      // Add to list
      const listEl = document.getElementById('__locator_list__');
      if (listEl) {
        const label = document.createElement('label');
        label.style.cssText = 'display: flex; align-items: flex-start; padding: 10px 12px; border-bottom: 1px solid #e0e0e0; cursor: pointer; background: #e8f5e9;';
        label.innerHTML = `
          <input type="checkbox" data-id="${newLocator.id}" checked style="margin: 3px 10px 0 0; cursor: pointer;">
          <div style="flex: 1; min-width: 0;">
            <div style="display: flex; align-items: center; gap: 8px; margin-bottom: 4px;">
              <span style="background: #4caf50; color: #fff; font-size: 10px; padding: 2px 6px; border-radius: 3px; font-weight: 600;">Custom</span>
              <span style="color: #0066cc; font-size: 12px; font-weight: 500;">custom</span>
              ${newLocator.isUnique ? '<span style="color: #2e7d32; font-size: 10px;">✓ Unique</span>' : '<span style="color: #d32f2f; font-size: 10px;">⚠ Not Unique</span>'}
            </div>
            <div style="font-family: monospace; font-size: 12px; color: #555; word-break: break-all; background: #f5f5f5; padding: 4px 8px; border-radius: 4px;">
              ${escapeHtml(newLocator.displayValue)}
            </div>
          </div>
        `;
        listEl.appendChild(label);
      }

      input.value = '';
    });

    // Save button
    document.getElementById('__save_btn__')?.addEventListener('click', async () => {
      const nameInput = document.getElementById('__locator_name__') as HTMLInputElement;
      const errorDiv = document.getElementById('__name_error__') as HTMLElement;
      const locatorName = nameInput.value.trim();

      if (!locatorName) {
        errorDiv.textContent = 'Please enter a locator name';
        errorDiv.style.display = 'block';
        nameInput.focus();
        return;
      }

      const selectedLocators = getSelectedLocators();
      if (selectedLocators.length === 0) {
        errorDiv.textContent = 'Please select at least one locator';
        errorDiv.style.display = 'block';
        return;
      }

      // Convert to the expected database format
      const formattedLocators = selectedLocators.map(loc => ({
        type: loc.type,
        locator: loc.locator
      }));

      const finalData: LocatorData = {
        locatorName,
        locators: formattedLocators,
        isFromIframe: locatorData.isInIframe || false,
        iframeSource: locatorData.iframeSrc || 'main-document',
        iframeId: locatorData.iframeId || null,
        iframeSrc: locatorData.iframeSrc || null,
        iframeName: locatorData.iframeName || null
      };

      try {
        const saveResult: SaveResult = await (window as any).saveLocator(finalData, false);
        
        if (saveResult.success) {
          closeModal();
          resolve({ saved: true, data: finalData, message: saveResult.message });
        } else if (saveResult.isDuplicate) {
          // Show duplicate handling options
          showDuplicateDialog(errorDiv, nameInput, finalData, resolve, closeModal);
        } else {
          errorDiv.textContent = saveResult.message;
          errorDiv.style.display = 'block';
        }
      } catch (error: any) {
        errorDiv.textContent = error.message || 'Failed to save locator';
        errorDiv.style.display = 'block';
      }
    });

    // Focus name input
    setTimeout(() => {
      (document.getElementById('__locator_name__') as HTMLInputElement)?.select();
    }, 100);
  });
}

function showDuplicateDialog(
  errorDiv: HTMLElement,
  nameInput: HTMLInputElement,
  finalData: LocatorData,
  resolve: (result: LocatorSaveResult) => void,
  closeModal: () => void
): void {
  errorDiv.innerHTML = `
    <div style="background: #fff3cd; padding: 12px; border-radius: 6px; margin-top: 8px; border: 1px solid #ffc107;">
      <div style="color: #856404; margin-bottom: 8px; font-weight: 500;">⚠️ A locator with this name already exists.</div>
      <div style="display: flex; gap: 8px; flex-wrap: wrap;">
        <button id="__replace_btn__" style="padding: 6px 12px; background: #ff5722; color: #fff; border: none; border-radius: 4px; cursor: pointer; font-size: 12px; font-weight: 500;">
          Replace Existing
        </button>
        <button id="__rename_btn__" style="padding: 6px 12px; background: #0066cc; color: #fff; border: none; border-radius: 4px; cursor: pointer; font-size: 12px; font-weight: 500;">
          Rename Current
        </button>
      </div>
    </div>
  `;
  errorDiv.style.display = 'block';

  document.getElementById('__replace_btn__')?.addEventListener('click', async () => {
    try {
      const saveResult: SaveResult = await (window as any).saveLocator(finalData, true);
      if (saveResult.success) {
        closeModal();
        resolve({ saved: true, data: finalData, message: 'Locator replaced successfully' });
      } else {
        errorDiv.innerHTML = `<span style="color: #d32f2f;">${saveResult.message}</span>`;
      }
    } catch (error: any) {
      errorDiv.innerHTML = `<span style="color: #d32f2f;">${error.message}</span>`;
    }
  });

  document.getElementById('__rename_btn__')?.addEventListener('click', () => {
    errorDiv.style.display = 'none';
    nameInput.focus();
    nameInput.select();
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

// ============================================================================
// MAIN ENTRY POINT
// ============================================================================

async function browserLocatorLogic(params: BrowserLocatorParams): Promise<LocatorSaveResult> {
  const { x, y, page } = params;

  try {
    // 1. Find element at coordinates
    const { element, isInShadow, isInIframe, iframeSrc, iframeId, iframeName } = findElementAtPoint(x, y);
    
    if (!element) {
      return { saved: false, error: 'No element found at coordinates' };
    }

    // 2. Promote to actionable element
    const actionableElement = promoteToActionable(element);

    // 3. Detect LWC component
    const { isLWC, componentName } = detectLWCComponent(actionableElement);

    // 4. Generate locators
    const locators = generateLocators(actionableElement, isLWC);

    if (locators.length === 0) {
      return { saved: false, error: 'Could not generate any locators for this element' };
    }

    // 5. Build locator data for UI
    const locatorData: UILocatorData = {
      tagName: actionableElement.tagName.toLowerCase(),
      attributes: getAttributes(actionableElement),
      isInShadowDom: isInShadow,
      isInIframe: isInIframe,
      iframeSrc: iframeSrc || null,
      iframeId: iframeId || null,
      iframeName: iframeName || null,
      isLWC: isLWC,
      lwcComponent: componentName
    };

    // 6. Show UI
    const rect = actionableElement.getBoundingClientRect();
    createHighlightBox(rect);

    // 7. Show modal and wait for result
    const result = await createLocatorModal(actionableElement, locators, locatorData);

    // 8. Cleanup
    removeExistingUI();

    return result;
  } catch (error: any) {
    console.error('[AccelQ Locator] Error:', error);
    removeExistingUI();
    return { saved: false, error: error.message || 'Unknown error occurred' };
  }
}

// ============================================================================
// BUNDLE EXPORT
// ============================================================================

export function createBrowserBundle(): string {
  return `
    const UNSTABLE_ATTRIBUTES = new Set(${JSON.stringify([...UNSTABLE_ATTRIBUTES])});
    const STABLE_ATTRIBUTES = ${JSON.stringify(STABLE_ATTRIBUTES)};
    const LWC_STABLE_ATTRIBUTES = ${JSON.stringify(LWC_STABLE_ATTRIBUTES)};
    
    ${findElementAtPoint.toString()}
    ${promoteToActionable.toString()}
    ${detectLWCComponent.toString()}
    ${makePlaywrightCompatible.toString()}
    ${generateLocators.toString()}
    ${validateAndFixXPath.toString()}
    ${validateCSSSelector.toString()}
    ${verifyLocatorUniqueness.toString()}
    ${getAllElementsIncludingShadowDOM.toString()}
    ${addFallbackLocators.toString()}
    ${addRecursiveTextLocators.toString()}
    ${addLWCShadowDOMSelectors.toString()}
    ${getAttributes.toString()}
    ${isUnstableId.toString()}
    ${getImplicitRole.toString()}
    ${getInputRole.toString()}
    ${getAccessibleName.toString()}
    ${getAssociatedLabel.toString()}
    ${getDirectTextContent.toString()}
    ${isTextElement.toString()}
    ${buildUniqueCssSelector.toString()}
    ${isUnstableClass.toString()}
    ${isUniqueSelector.toString()}
    ${buildPositionBasedXPath.toString()}
    ${buildSimpleParentPath.toString()}
    ${buildSiblingBasedXPath.toString()}
    ${buildFullXPath.toString()}
    ${buildIdBasedXPath.toString()}
    ${buildFullCssPath.toString()}
    ${createHighlightBox.toString()}
    ${removeExistingUI.toString()}
    ${generateLocatorName.toString()}
    ${formatName.toString()}
    ${createLocatorModal.toString()}
    ${showDuplicateDialog.toString()}
    ${getPriorityColor.toString()}
    ${escapeHtml.toString()}
    ${browserLocatorLogic.toString()}
    
    return browserLocatorLogic(params);
  `;
}

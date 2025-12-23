# Locator Generation Logic Update

## Overview
Updated the locator generation algorithm in `src/modules/ise/services/ise.service.ts` to provide unique, stable, and resilient locators for both normal DOM and Shadow DOM elements (including Salesforce Lightning Web Components).

## Key Changes

### 1. Shadow DOM Locator Prioritization
**Location:** Lines 2156-2183 (scoreForType function)

**Change:** Increased priority of shadow-chain locators
- **Before:** `"shadow-chain": 50` (lower priority than most strategies)
- **After:** `"shadow-chain": 16` and `"shadow-chain-attr": 17` (high priority, just after stable attributes)

**Impact:** Shadow DOM locators now rank higher than generic attributes, text, class, and other strategies, ensuring they're selected first for elements inside shadow roots.

### 2. Enhanced Shadow Chain Generation
**Location:** Lines 2042-2119 (buildShadowChain function)

**Added Strategies:**
1. **Progressive shadow chains** - Full path from shadow hosts to target element
2. **Attribute-enhanced chains** - Combines shadow host chain with stable element attributes (id, data-testid, aria-label, etc.)
3. **Text-based chains** - Uses element text content when available and concise (<50 chars)
4. **Custom element direct access** - Direct selectors for web components (tags with `-`)
5. **Custom element with classes** - Combines custom element tag with CSS classes

**Example Output for Salesforce LWC:**
```javascript
// Strategy 1: Full chain
"css=one-app-launcher-header >> css=button[aria-label='App Launcher']"

// Strategy 2: With attributes
"css=one-app-launcher-header >> css=button[data-testid='launcher-btn']"

// Strategy 3: With text
"css=one-app-launcher-header >> css=button:has-text('App Launcher')"

// Strategy 4: Direct custom element
"css=one-app-launcher-header"

// Strategy 5: Custom element with class
"css=one-app-launcher-header.slds-context-bar__button"
```

### 3. Unified Locator Generation
**Location:** Lines 2258-2277

**Change:** Removed conditional logic
- **Before:** Used legacy `getLocatorsInfoFromDom()` for normal DOM, `SelectorEngineV3` only for Shadow DOM
- **After:** Always uses `SelectorEngineV3.generate()` for all elements

**Configuration:**
```javascript
SelectorEngineV3.generate(el, {
  maxDepth: 10,           // Deep traversal for complex structures
  requireVisible: true,   // Only generate locators for visible elements
  maxResults: 15          // More candidates for better selection
})
```

**Impact:** Consistent, high-quality locators across all scenarios (normal DOM, Shadow DOM, iframes, LWC)

## Locator Priority Order (Score)

1. **10** - Role-based (semantic HTML roles)
2. **12** - ID attribute (`attr-id`)
3. **13-15** - Stable data attributes (`data-testid`, `data-test`, `data-label`)
4. **16** - Shadow chain (`shadow-chain`) ⭐ **NEW PRIORITY**
5. **17** - Shadow chain with attributes (`shadow-chain-attr`) ⭐ **NEW**
6. **18** - Generic attributes (`attr`)
7. **20** - Text content (`text`)
8. **25-45** - CSS selectors, ancestors, siblings
9. **90+** - Fallbacks (nth-child, absolute paths)

## Benefits

### 1. **Uniqueness**
- Multi-strategy approach ensures at least one unique locator
- Attribute-based strategies (id, data-testid) ranked highest
- Shadow DOM boundaries properly traversed

### 2. **Stability (Non-Flaky)**
- Prioritizes semantic attributes over positional selectors
- Avoids nth-child unless necessary
- Text-based locators only for short, stable text (<50 chars)

### 3. **Change Resilience**
- Multiple fallback strategies (15 candidates generated)
- Progressive chain building (parent → child)
- Class and position fallbacks if attributes change

### 4. **Playwright Compatibility**
- Uses Playwright's `>>` shadow-piercing combinator
- Format: `css=host >> css=element`
- Supports deep shadow DOM traversal

## Testing Recommendations

### Test Case 1: Salesforce Lightning Button
```javascript
// Element: <one-app-launcher-header><button aria-label="App Launcher"></button></one-app-launcher-header>
// Expected: css=one-app-launcher-header >> css=button[aria-label="App Launcher"]
// Score: 16 (shadow-chain)
```

### Test Case 2: Normal DOM Button
```javascript
// Element: <button data-testid="submit-btn">Submit</button>
// Expected: css=button[data-testid="submit-btn"]
// Score: 13 (attr-data-testid)
```

### Test Case 3: Nested Shadow DOM
```javascript
// Element: <outer-component><inner-component><button id="action"></button></inner-component></outer-component>
// Expected: css=outer-component >> css=inner-component >> css=button#action
// Score: 16 (shadow-chain)
```

## Validation

After deployment, verify:
1. ✅ Shadow DOM elements return locators with `>>` separator
2. ✅ Locator score is 16-17 for shadow-chain types
3. ✅ At least 3-5 unique locators generated per element
4. ✅ First locator (lowest score) is most stable
5. ✅ All locators work with Playwright's `page.locator()`

## Rollback Plan

If issues occur, revert to commit before this change:
```bash
git revert <commit-hash>
```

Or temporarily disable SelectorEngineV3:
```javascript
// Temporary fallback (line 2258)
const data = getLocatorsInfoFromDom(element, iframeChain);
```

## Related Files
- `src/modules/ise/services/ise.service.ts` - Main locator generation logic
- `src/common/test-executor/base/base-executor.ts` - Locator execution in tests
- `src/modules/locators/` - Locator storage and management

## References
- [Playwright Shadow DOM Documentation](https://playwright.dev/docs/other-locators#css-matching-shadow-dom)
- [Salesforce LWC Shadow DOM](https://developer.salesforce.com/docs/component-library/documentation/en/lwc/lwc.create_dom)
- [Web Components Shadow DOM](https://developer.mozilla.org/en-US/docs/Web/API/Web_components/Using_shadow_DOM)

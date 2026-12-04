export const WCAG_AA_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] as const;

/**
 * Rules the jsdom (Jest) lane cannot evaluate: both need layout and a canvas, which jsdom lacks,
 * and axe-core 4.13 reports the gap through `console.error`, which the console gate turns into a
 * failure. WCAG 1.4.3 is owned by the Playwright lane, which runs in real browsers.
 */
export const JSDOM_INCAPABLE_RULES = ['color-contrast', 'link-in-text-block'] as const;

export interface A11yException {
  /** axe rule id, e.g. `color-contrast`. */
  ruleId: string;
  /** CSS selector the offending element must match (`Element.matches`); `*` is never accepted. */
  selector: string;
  /** Why the violation is accepted debt rather than fixed. */
  reason: string;
  /** GitHub issue that tracks removing the exception. */
  trackingUrl: string;
}

const PALETTE_CONTRAST_ISSUE = 'https://github.com/VilnaCRM-Org/crm/issues/276';

/**
 * Accepted WCAG debt, per docs/accessibility/acceptance-standard.md. Every entry names one rule,
 * one exact scope, a reason and a tracking issue; an entry is deleted when its issue closes.
 */
export const A11Y_EXCEPTIONS: readonly A11yException[] = [
  {
    ruleId: 'color-contrast',
    selector: 'a[href="/"].MuiButton-root > span.MuiTypography-root',
    reason: 'Back-to-main label: Figma grey[50] #969B9D on white is 2.81:1; token owned by design.',
    trackingUrl: PALETTE_CONTRAST_ISSUE,
  },
  {
    ruleId: 'color-contrast',
    selector: '#auth-form-card > button.MuiButton-text',
    reason: 'Challenge back control: Figma grey[50] #969B9D on white is 2.81:1; owner 2026-11-04.',
    trackingUrl: PALETTE_CONTRAST_ISSUE,
  },
  {
    ruleId: 'color-contrast',
    selector: 'form button[type="submit"].MuiButton-contained',
    reason: 'Submit button is white on the Figma primary #1EAEFF (2.45:1); token owned by design.',
    trackingUrl: PALETTE_CONTRAST_ISSUE,
  },
  {
    ruleId: 'color-contrast',
    selector:
      'section > a.MuiButton-text[href="/sign-up"], section > a.MuiButton-text[href="/sign-in"]',
    reason: 'Auth switcher: Figma grey[50] #969B9D on #FBFBFB is 2.71:1; token owned by design.',
    trackingUrl: PALETTE_CONTRAST_ISSUE,
  },
  {
    ruleId: 'color-contrast',
    selector: 'form a.MuiLink-root[href="/password-recovery"]',
    reason: 'Forgot-password link: toolkit brand #1EAEFF on white is 2.45:1; product-owner DEV-67.',
    trackingUrl: PALETTE_CONTRAST_ISSUE,
  },
  {
    ruleId: 'color-contrast',
    selector: 'footer a.MuiLink-root > p.MuiTypography-root',
    reason:
      'Footer links: MUI default #1976D2 on #F4F5F6 is 4.21:1; UILink theme drops the palette.',
    trackingUrl: PALETTE_CONTRAST_ISSUE,
  },
  {
    ruleId: 'color-contrast',
    selector: '#error-page-actions > .MuiButton-contained',
    reason:
      'Error-page primary action: white on Figma primary #1EAEFF is 2.46:1; token owned by design.',
    trackingUrl: PALETTE_CONTRAST_ISSUE,
  },
  {
    ruleId: 'color-contrast',
    selector: '#error-page-digits > span',
    reason:
      'Error-page status digits: #1EAEFF / #FFC01E on #FBFBFB are 2.37:1 / 1.58:1; design-owned.',
    trackingUrl: PALETTE_CONTRAST_ISSUE,
  },
  {
    ruleId: 'color-contrast',
    selector:
      '#auth-form-card > a.MuiButton-contained[href="/sign-in"], ' +
      '#auth-form-card > a.MuiButton-contained[href="/password-recovery"]',
    reason:
      'Recovery in-card link buttons: white on the Figma primary #1EAEFF is 2.45:1; design-owned.',
    trackingUrl: PALETTE_CONTRAST_ISSUE,
  },
  {
    ruleId: 'color-contrast',
    selector: '#auth-form-card > a.MuiButton-contained[href="/settings"]',
    reason:
      'E-mail link result action to settings: white on the Figma primary #1EAEFF is 2.45:1; ' +
      'owner decision 2026-12-03 (PR #416 plan D2): build these frameless pages from the ' +
      'recovery result card and its tokens; contrast gaps accepted by the owner 2026-11-24.',
    trackingUrl: PALETTE_CONTRAST_ISSUE,
  },
  {
    ruleId: 'color-contrast',
    selector: '#social-sign-in-actions > .MuiButton-contained',
    reason:
      'Social sign-in callback primary action: white on the Figma primary #1EAEFF is 2.45:1; ' +
      'design-owned.',
    trackingUrl: PALETTE_CONTRAST_ISSUE,
  },
  {
    ruleId: 'color-contrast',
    selector: '#settings-greeting',
    reason:
      'Settings greeting: Figma grey #969B9D on white is 2.81:1; product-owner call, issue #330.',
    trackingUrl: PALETTE_CONTRAST_ISSUE,
  },
  {
    ruleId: 'color-contrast',
    selector: 'nav a[aria-current="page"], nav a[aria-current="page"] > span',
    reason:
      'Current navigation row, group-header label and sub-item: Figma active #0399ED on the ' +
      '10% #1EAEFF tint is 2.8:1; owner-accepted in OQ-14.',
    trackingUrl: PALETTE_CONTRAST_ISSUE,
  },
  {
    ruleId: 'color-contrast',
    selector:
      '#auth-form-card > a.MuiButton-text[href="/sign-in"], ' +
      '#auth-form-card > button.MuiButton-text',
    reason: 'Recovery back link: Figma grey[50] #969B9D on white is 2.81:1; user decision on #315.',
    trackingUrl: PALETTE_CONTRAST_ISSUE,
  },
];

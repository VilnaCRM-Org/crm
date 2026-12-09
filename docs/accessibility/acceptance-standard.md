# Accessibility acceptance standard

**Conformance target: WCAG 2.1 Level AA.** Every page and component this repository ships must
meet it, and the gates below (issue #118) make that a merge condition rather than a review
opinion. The palette exceptions tracked in #276 (the `A11Y_EXCEPTIONS` entries below) are known
non-conformances kept by owner decision, not passes. WCAG 2.2 AA (`wcag22aa`, in practice the
`target-size` rule) is the next ratchet; the
44 px floor on the primary auth controls in `tests/e2e/mobile/` already covers its largest
surface and the remaining under-sized controls are tracked as design work.

## What is enforced

| Layer          | Tool                     | Check                              |
| -------------- | ------------------------ | ---------------------------------- |
| Static JSX     | `eslint-plugin-jsx-a11y` | `make lint-eslint`                 |
| Component      | `jest-axe`               | `make test-a11y-unit`              |
| Route          | `@axe-core/playwright`   | `make test-a11y-e2e`               |
| Keyboard       | Playwright               | `make test-a11y-e2e`               |
| Category score | Lighthouse               | `performance testing`, second line |

The component lane calls [`expectNoA11yViolations`][component-helper] over the `UI*` components and
pages listed in [`tests/unit/a11y/`][unit] and also runs inside `make test-unit-all`. The route lane
calls [`expectNoAxeViolations`][route-helper] on every route in `src/routes/route-paths.ts` and
`src/modules/user/lib/route-paths.ts` in Chromium, Firefox and WebKit, and the keyboard lane uses
[`expectTabOrder`][keyboard-helper] to assert tab order, `:focus-visible`, a visible focus change
and Space/Enter activation, and `expectArrowKeyWalk` from the same helper to walk a roving-focus
menu with ArrowDown/ArrowUp (wrapping), Home and End, each stop focused, `:focus-visible` and
visibly changed. Both Playwright lanes ride the `accessibility testing` check. Lighthouse keeps its
0.95 desktop / 0.90 mobile accessibility scores on `/`, `/sign-in`, `/sign-up`, `/forbidden`,
`/server-error`, the catch-all 404 (`/definitely-not-a-route`), `/password-recovery` and
`/password-reset` (with a fixed, non-empty dummy value in its `token` query parameter, so the form
renders rather than the invalid-link state), and the three e-mail link pages `/confirm-email`,
`/email-change/confirm` and `/email-change/cancel` (each with a fixed dummy `token`, so they audit
the invalid-link result a cold entry from a stale e-mail shows) as a second signal, not the primary
gate.

The **rule set** is one constant, [`WCAG_AA_TAGS`][config] = `wcag2a`, `wcag2aa`, `wcag21a`,
`wcag21aa`; both axe layers import it and no test re-declares it. `best-practice` rules are
advisory and are not part of the gate: in jsdom they false-fail every rendered fragment
(`region`, `landmark-one-main`, `page-has-heading-one`), and at route level the one worth
enforcing — no positive `tabindex` — is asserted explicitly by the route spec instead.

**The Jest lane cannot judge colour.** jsdom performs no layout and has no canvas, so
`color-contrast` and `link-in-text-block` are disabled there ([`JSDOM_INCAPABLE_RULES`][config]);
axe-core 4.13 would otherwise report the gap through `console.error`, which the console gate
turns into a failure. WCAG 1.4.3 is owned by the Playwright lane, which runs in real browsers. A
green component test is therefore evidence of names, roles, states, labels and structure — never
of contrast.

## Definition of done for a page or component

A change is accessibility-done when all of the following hold, in addition to the gates passing:

- Every interactive control has an accessible name that matches its visible label (2.5.3), and
  every form field is labelled with `<label htmlFor>` or `aria-labelledby`, never placeholder
  text alone (1.3.1, 3.3.2). Validation errors are tied to their field through
  `aria-describedby` and the field carries `aria-invalid` (3.3.1).
- Everything reachable with a pointer is reachable and operable with the keyboard alone, in an
  order that follows the reading order (2.1.1, 2.4.3), with a focus indicator visible on every
  stop (2.4.7). A modal dialog traps focus while open and returns it on close. A menu-button
  menu (the WAI-ARIA APG menu-button pattern) does not trap: Tab closes it and moves on in the
  page order, and Escape closes it and returns focus to its button.
- Icon-only controls have a text alternative; decorative images have `alt=""` and are hidden from
  the accessibility tree (1.1.1).
- Text contrast is at least 4.5:1, large text and UI component boundaries at least 3:1 (1.4.3,
  1.4.11). Colour is never the only carrier of meaning (1.4.1).
- Content that changes without a page load is announced through a live region when it matters
  (`UILiveStatus`), and never through two competing mechanisms (4.1.3).
- New routes are added to the route-coverage manifest, so the route scan reaches them, and to
  `lighthouse/constants.js` when they are user-facing pages.

Locate elements in tests by user-facing semantics (`getByRole`, `getByLabelText`, `getByText`);
`src/` ships no `data-testid` (issue #90).

## Exception process

A violation the gate reports is fixed at its source. The single sanctioned alternative is a
scoped entry in [`A11Y_EXCEPTIONS`][config]:

```ts
{
  ruleId: 'color-contrast',
  selector: 'form button[type="submit"].MuiButton-contained',
  reason: 'Submit button is white on the Figma primary #1EAEFF (2.45:1); token owned by design.',
  trackingUrl: 'https://github.com/VilnaCRM-Org/crm/issues/276',
}
```

- `ruleId` names exactly one axe rule; `selector` is a CSS selector the offending element must
  match (`Element.matches`), so a hashed emotion class is never a valid scope and `*` is rejected
  by the filter itself; `reason` states why the debt is accepted rather than fixed; `trackingUrl`
  is the GitHub issue that owns removing it.
- The filter removes only the violation nodes that match both the rule and the selector — every
  other node of the same rule stays reported, so an exception can never widen into a rule
  suppression.
- An entry is deleted in the pull request that closes its tracking issue. The allowlist contract
  in [`tests/unit/a11y/a11y-gate.test.tsx`][gate-test] fails the build on an entry missing any
  of the four fields, and pins that a nameless button and an `alt`-less image really fail.
- Never satisfy the gate with `eslint-disable`, `axe.configure` rule removal, `test.skip` /
  `test.fixme`, a widened selector, or a re-introduced `if (count > 0)` guard around an
  assertion — `playwright/no-conditional-in-test` and `playwright/no-wait-for-timeout` are
  `error` for exactly that reason.

### Current exceptions

Fourteen `color-contrast` entries, all rooted in Figma palette tokens (`#1EAEFF` primary,
`grey[50]` `#969B9D`) and the `UILink` theme dropping the palette, tracked together in
[issue #276](https://github.com/VilnaCRM-Org/crm/issues/276). Two of them belong to the error
pages (issue #309): the primary actions (`#error-page-actions > .MuiButton-contained`, white on
`#1EAEFF` at 2.46:1) and the decorative status digits (`#error-page-digits > span`, `#1EAEFF` and
`#FFC01E` on `#FBFBFB` at 2.37:1 and 1.58:1). The digits are `aria-hidden` decoration; the status
is announced by the page heading and a visually hidden status-code line. Fixing them changes rendered
colour and therefore every visual baseline, which is why they are design-owned work rather than
part of the gate's own pull request. One more covers the sign-in "Забули пароль?" link
(`form a.MuiLink-root[href="/password-recovery"]`), the toolkit brand text link at `#1EAEFF` on
white (2.45:1). The colour is the product owner's decision (ui-toolkit DEV-67); the accessible
alternative is the toolkit `tone="accessible"` (`#0074B5`, 5.04:1). The eighth covers the
password-recovery in-card link buttons (issue #315), "До входу" on the "check your e-mail" view
of `/password-recovery` and "Запросити нове посилання" on the invalid-link view of
`/password-reset`
(`#auth-form-card > a.MuiButton-contained[href="/sign-in"]` and
`#auth-form-card > a.MuiButton-contained[href="/password-recovery"]`):
contained links that reuse the submit-button styling, white on `#1EAEFF` at 2.45:1, so they carry
the same design-owned debt as the submit button. The ninth covers the "Назад" back link at the top
of the recovery cards (`#auth-form-card > a.MuiButton-text[href="/sign-in"]` and
`#auth-form-card > button.MuiButton-text`), whose text and chevron use the Figma `grey[50]`
`#969B9D` on white (2.81:1). The colour follows Figma by the user's decision for issue #315; the
accessible alternative is `#404142` (10.2:1), which the link's focus ring keeps, so focus
visibility still clears 3:1.
The tenth covers the settings greeting
"Вітаємо!" on `/settings` (`#settings-greeting`, issue #330), plain text in the Figma grey
`#969B9D` on white at 2.81:1: the product owner kept the Figma token over the `#57595B` (7.03:1)
the plan proposed, so it carries the same token debt as the back-to-main label and the auth
switcher, while the name beside it stays `#1A1C1E`. The eleventh covers the current navigation
entry of the app shell (issue #362): the active row, group-header label and sub-item in the
sidebar and in the mobile drawer, whose list sits in its own `<nav>`
(`nav a[aria-current="page"]` and `nav a[aria-current="page"] > span`), which render the Figma
active `#0399ED` on the 10% `#1EAEFF` tint at 2.8:1, a value the product owner accepted (OQ-14).
It does not conform to WCAG 2.1 AA: SC 1.4.3 for the label and SC 1.4.11 for the icon-only current
rail row. The owner re-confirmed keeping it on 2026-11-09; it is tracked in #276.
The twelfth is the two-factor challenge's "Назад" (`#auth-form-card > button.MuiButton-text`):
the same selector the ninth lists for the recovery cards' button-form back control, since both
render `CardBackControl`. It stays a separate entry only so the challenge's owner decision of
2026-11-04 carries its own reason; removing either entry leaves the challenge covered.
The thirteenth covers the primary action of the social sign-in callback page
(`#social-sign-in-actions > .MuiButton-contained`, specs/social-sign-in): "Спробувати ще раз", or
"Повернутися до входу" when it is the only action, white on `#1EAEFF` at 2.45:1, the same
design-owned debt as the submit button; the secondary text-variant link below it uses the
accessible `#0074B5` (5.04:1) and needs no entry.
The fourteenth covers the settings link of the e-mail link result card on `/confirm-email`,
`/email-change/confirm` and `/email-change/cancel`
(`#auth-form-card > a.MuiButton-contained[href="/settings"]`, PR #416): it renders through the
same `RecoveryResultView` as the recovery in-card links, white on `#1EAEFF` at 2.45:1, and carries
the same design-owned debt. It is a maintainer decision for these pages, not an oversight: the
three pages have no Figma frame, and on 2026-12-03 the maintainer decided (decision D2 of
`specs/user-service-v292-wiring/planning-artifacts/plan-user-service-v292-wiring-2026-12-03.md`)
to build them from the existing recovery result card and its tokens. Screenshots of the unfinished
pages went to the maintainer the same day; that was a check of work in progress, not a sign-off on
a final design. The decision rests on the rulings of 2026-11-23 (every colour follows Figma) and
2026-11-24 (the contrast gaps that follow are accepted), so the action keeps the
Figma primary until #276 changes the token.

A known gap axe cannot see, tracked under the same issue: auth input placeholders render the
`grey[50]` `#969B9D` token at full opacity (about 2.8:1 on white, under the 4.5:1 of SC 1.4.3),
as the Figma frames draw them. axe does not evaluate `::placeholder`, so no exception entry
exists for it. Every field keeps a visible label; the placeholders copy Figma
(`vilnaCRM@gmail.com` and `Михайло Светський` are example values, not instructions), apart from
the password placeholder, which uses Ukrainian "Введіть пароль" instead of the frame's Russian
text, by the user's decision for issue #309.

The checked remember-me checkbox is the second such gap: the toolkit fill `#1EAEFF` against the
white page, and the white tick against that fill, are each 2.45:1, under the 3:1 of SC 1.4.11,
by the product owner's decision
(ui-toolkit DEV-67). axe's `color-contrast` rule does not evaluate non-text contrast, so no
exception entry exists for it either; it is resolved when #276 closes or the toolkit fill reaches
3:1.

The third was in the app shell (issue #362) and is resolved: three active controls whose only
visible identifier at rest is a glyph, the Settings disclosure chevron in the sidebar and the mobile
drawer, the icon-only sidebar collapse handle, and the default rows of the collapsed rail, whose
labels are visually hidden. Figma's `grey[50]` `#969B9D` on white is 2.81:1, under the 3:1 of SC
1.4.11, and the product owner kept it on 2026-10-27. On 2026-11-09 the owner chose to fix it
instead (DV-15): the three glyphs now rest at `customColors.text.muted` `#57595B`, about 7:1 on
white. `tests/unit/a11y/non-text-contrast.test.ts` fails if any of them drops under 3:1, since no axe
rule tests non-text contrast. Hover, the current rail row and focus indicators are outside this
fix, as are the icons of expanded rows, which sit beside a visible label. See
[the shell README, DV-15](../../src/components/ui-app-shell/README.md#dv-15-the-icon-only-shell-glyphs-reach-31-owner-decision-2026-11-09).

The fourth is the password-visibility toggle of `UIPasswordField`: its eye and eye-off glyphs
(`src/modules/user/components/ui-password-field/assets/eye.svg`, `eye-off.svg`) are stroked in
`grey[50]` `#969B9D`, 2.81:1 on white under the 3:1 of SC 1.4.11, and are the toggle's only visible
identifier. Its accessible name is the localized show or hide `aria-label`, and its focus indicator
is outside the gap. It keeps the Figma token on the same terms as the shell glyphs above, was
recorded on 2026-11-03, and no axe rule tests non-text contrast, so no exception entry exists for
it; it is resolved when #276 closes.

The two-factor code cells take the Figma states on the owner's decision of 2026-11-04: a `#E1E7EA`
rest border (1.24:1 on white, under the 3:1 of SC 1.4.11), and a focused cell marked only by a soft
shadow and the caret, with no outline, so its focus indicator also falls short of SC 1.4.11 though
it stays visible under SC 2.4.7. No axe rule tests either, so no exception entry exists for them;
the owner put them under #276 on 2026-11-18, and they are resolved when it closes.
The challenge's "Назад" takes the Figma `#969B9D` (2.81:1) under the twelfth allowlist entry.

A linked tile of the settings "Соціальні мережі" card takes Figma `315:11754` on the owner's
decision of 2026-11-23 (every colour follows Figma): a `#1EAEFF` border and a `#1EAEFF` unlink bin
on the `#E8F7FF` fill. The bin is 2.24:1 on the fill, and the border 2.24:1 on the fill and 2.46:1
on the white card, all under the 3:1 of SC 1.4.11; with the fill they are the only visual signs
that a tile is linked. The tile's accessible name ends with ", підключено" (", linked") and the bin
is named "Відключити {provider}", so assistive technology does not rely on them, and the bin's
focus ring is the shared 2 px `#1A1C1E` outline. No axe rule tests non-text contrast, so no
exception entry exists; the gap is tracked in #276 and is resolved when it closes.

The avatar edit badge in the settings profile header (`AvatarMenuButton`, PR #416) keeps the
Figma primary on the owner's decisions of 2026-11-23 (every colour follows Figma) and 2026-11-24
(the contrast gaps that follow are accepted): a white pencil glyph on a `#1EAEFF` disc, 2.45:1,
under the 3:1 of SC 1.4.11, and the button's only visible identifier. Its accessible name is the
localized `settings.avatar.change` `aria-label`, and its focus ring is the shared outline. No axe
rule tests non-text contrast, so no exception entry exists; the gap is tracked in #276 and is
resolved when it closes.

The sign-in two-factor challenge submits on its sixth digit with no advance notice, which departs
from WCAG 3.2.2 On Input: entering a value changes context, and a person who has not been told so
can be surprised by it, most of all on a screen reader. The owner chose it on 2026-11-04 and declined
an advance sentence to keep the Figma copy. "Підтвердити" stays, the recovery-code field and the
setup confirmation keep an explicit submit, and no axe rule tests this, so no exception entry exists
for it. The owner put it under #276 on 2026-11-18; it is resolved by telling the user first or by
going back to an explicit submit, and #276 tracks that.

### The user-menu chip and WCAG 2.5.3 (resolved, 2026-11-13)

axe 4.14 runs `label-content-name-mismatch` under the `wcag21a` tag, and it counts every visible
text node of a control, `aria-hidden` ones included. The user-menu chip draws the user's initials in
an `aria-hidden` avatar beside the name, and on mobile it shows the avatar alone, so the chip
showed "ОП Олена Петренко" (desktop) or "ОП" (mobile) while its accessible name was "Олена
Петренко, Меню користувача". SC 2.5.3 Label in Name requires the visible label text to be
contained in the accessible name, so the initials were missing from it (pull request #387).

The name now starts with the initials it shows: `user_menu.button_named` is
"{{monogram}}, {{name}}, Меню користувача" (`en`: "{{monogram}}, {{name}}, User menu"), giving
"ОП, Олена Петренко, Меню користувача". A speech-input user who says what they see on either
layout reaches the chip. The cost is that screen readers announce the initials before the name.
The initials stay a DOM text node and no exception entry exists: the rule runs unchanged.

- `tests/e2e/modules/app-shell.spec.ts` asserts in a real browser that the chip shows the initials
  and that its name starts with them.
- `tests/unit/modules/user/features/settings/hooks/use-chip-label.test.tsx` pins the label in both
  locales, and every test that names the chip asserts the full name.

### The recovery-codes copy button and WCAG 2.5.3 (owner decision, 2026-11-23)

After a copy, "Скопіювати коди" reads "Коди скопійовано" for 3 s (FR-30 as amended on 2026-11-23).
The text not shown is `aria-hidden` and invisible, so the accessible name always equals the visible
text, and SC 2.5.3 Label in Name holds in both states. What changes is the name itself: a
speech-input user who says "Скопіювати коди" during those 3 s does not reach the button until it
reads that again. The owner chose the text swap over the separate line of 2026-11-18; the polite
status region announces the result in both cases, and focus stays on the button. No exception entry
exists: `label-content-name-mismatch` passes in both states.

- `tests/unit/modules/user/features/settings/components/two-factor-settings/copy-button.test.tsx`
  finds the same button by "Скопіювати коди" before a copy and by "Коди скопійовано" during the
  hold, and by "Скопіювати коди" again after 3 s.

## Adding coverage

- **A new `UI*` component**: add a row to `componentCases` in
  [`tests/unit/a11y/ui-components.a11y.test.tsx`][unit] rendering it in its representative
  states (idle, error, loading). Mock its `.svg` imports the way the file already does.
- **A new route**: add it to `routeScans` in [`tests/e2e/a11y/routes.a11y.spec.ts`][routes] with
  the selector that proves the page has finished rendering, and its manifest row in
  `tests/e2e/route-coverage.tsv`.
- **A new form or focus-trapping surface**: add a keyboard spec beside
  [`sign-in-keyboard.a11y.spec.ts`][keyboard-spec] using `expectTabOrder` for the order and
  `visibleFocus: true` on every stop whose focus style is static (inputs, outlined buttons and
  links). A ripple-only cue does not register as a computed-style change; treat such a control
  as a 2.4.7 finding to fix, not a stop to skip.

Run the whole gate locally with `make test-a11y`; the Playwright half needs the production
stack (`make start-prod`), which the target starts.

[config]: ../../tests/utils/a11y/axe-config.ts
[component-helper]: ../../tests/utils/a11y/expect-no-a11y-violations.ts
[route-helper]: ../../tests/utils/a11y/expect-no-axe-violations.ts
[keyboard-helper]: ../../tests/utils/a11y/keyboard.ts
[unit]: ../../tests/unit/a11y/ui-components.a11y.test.tsx
[gate-test]: ../../tests/unit/a11y/a11y-gate.test.tsx
[routes]: ../../tests/e2e/a11y/routes.a11y.spec.ts
[keyboard-spec]: ../../tests/e2e/a11y/sign-in-keyboard.a11y.spec.ts

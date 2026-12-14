# BEARS 1.2 – Roadmap

Open weak points found while testing 1.1.0 (test posts Rule 00 – Rule 05), with a proposal for each. Items already fixed in 1.1.0 are not listed.

Status: `[ ]` open · `[~]` in progress · `[x]` done

---

## Before uploading 1.1.0 to WordPress.org (SVN)

- [ ] **Run Plugin Check / PHPCS** (WordPress Coding Standards) and fix what it reports. WordPress.org runs the same checks.
- [ ] **Check Kristóf's old repository** (kriszR/bears-accessibility): it shows 8 commits, the import brought 6. If any commit is newer than `6d32b12`, review and merge it.
- [ ] Screenshots, banner and icon into SVN `assets/` (see readme.txt › Screenshots for the five captions).

---

## 1.1.2 – Accessibility of the BEARS interface itself

Needed before suggesting BEARS for the WP Accessibility Knowledge Base list ("Have an accessible admin interface").

- [x] **Focus is lost after Apply**
  - *Seen:* code review – the fixed card is removed and keyboard focus falls back to the page.
  - *Fix:* move focus to the next card's title (`tabIndex="-1"`), and announce the result with `speak()` from `@wordpress/a11y` (e.g. "Fixed. 3 issues left."); when no issue is left, focus the Structure status.

- [x] **No feedback when paging between cards**
  - *Seen:* code review – ‹ › changes the card silently; at the first/last card the disabled button drops out of the tab order.
  - *Fix:* focus the new card's title after paging; use `accessibleWhenDisabled` on the pager buttons.

- [x] **One colour below 4.5:1**
  - *Seen:* `.bears-step--off` number and title `#757575` on `#f6f7f7` = 4.29:1.
  - *Fix:* use `#646970`.

- [ ] **Keyboard test** of the panel and Settings → BEARS before release (Tab order, visible focus, Enter/Space on every control).

---

## Images

- [ ] **Uncertain image role (decorative vs informative)**
  - *Seen:* Rule 01, image 1 – classified informative in one run, decorative in another.
  - *Proposal:* when `confidence < 0.6` or `needs_review` is true, the card offers **both** options (decorative / with this description) with the AI's reason, and the editor chooses.

- [ ] **Misread numbers in images of text**
  - *Seen:* only a generic warning is shown before applying.
  - *Proposal:* review view with the image **enlarged next to the text**, numbers (times, phone numbers, prices) highlighted for one-by-one comparison.

- [ ] **Length rule only for the Image block**
  - *Seen:* code review – `ImgAltLength` checks `core/image` only.
  - *Proposal:* apply the 125-character rule to Cover and Media & Text as well, like the other image rules.

- [ ] **Narrow list of generic alt words**
  - *Seen:* code review – `GENERIC_ALTS` holds a few English, Hungarian and German words.
  - *Proposal:* longer list per content language ("image", "photo", "logo", "banner", "kép", "fotó"…).

- [ ] **Legacy BEARS decorative flag**
  - *Seen:* 1.0.x stored `bears_accessibility_isDecorativeImage`; on WordPress 7.0 only the core `isDecorative` counts, so the old flag stays on the block unused.
  - *Proposal:* migrate it silently to core `isDecorative` (or remove it) when the block is edited.

## Links

- [ ] **Sentence with formatting cannot be rewritten**
  - *Seen:* R2 – a bold sentence falls back to "existing words as the link" or a manual notice.
  - *Proposal:* rewrite that **keeps the inline formatting**, or marks exactly which part needs manual editing.

- [ ] **Weak models fail the rewrite validation**
  - *Seen:* R2 – the mini model did not produce a valid rewrite.
  - *Proposal:* after two failed validations, **retry automatically with the stronger configured model** and say so on the card.

## Headings

- [ ] **Vague-heading detection depends on prompt examples**
  - *Seen:* R3 – "Egyéb" was only caught after adding examples to the prompt.
  - *Proposal:* rule-based base list of generic headings in several languages ("Other", "More", "Egyéb", "Sonstiges"…); AI confirms or adds to it.

## Text

- [ ] **Contrast fix stops right at the limit**
  - *Seen:* Rule 00 – `#C8C8C8` became `#929292`, exactly 3:1.
  - *Proposal:* **colour swatches** from the theme palette, a small margin above the threshold, optional AA / AAA level.

- [ ] **Font size picker is complex for simple users**
  - *Seen:* Rule 00 – an over-large size was easy to pick.
  - *Proposal:* theme font size presets as **buttons** ("Medium", "Large"); custom slider only below them.

## Panel and languages

- [ ] **Assumed content language is not visible**
  - *Seen:* confusion between Site Language and user language during testing.
  - *Proposal:* a small line in the panel: "Content language: Hungarian · Interface: English", with a link to the setting.

- [ ] **Stored AI results hidden when AI is off**
  - *Seen:* Rule 03 with the AI provider disabled – Meaning shows "not checked".
  - *Proposal:* show the last stored results **read-only**, marked as "last check", with no new requests.

## Technical

- [ ] **Author URI in the plugin header** points to `https://dcs.uni-pannon.hu/` (from 1.0.2). Decide with Kristóf whether to remove or change it; ships with the next version.

- [ ] **Full screen reader test** of the panel (NVDA + Firefox, VoiceOver + Safari): card reading order, live announcements, colour picker and radio groups. Fix what it finds.
- [ ] **Remove unused code:** `src/js/GetParentWithBackground.js` and old image code.
- [ ] **End-to-end tests** (e.g. Playwright) using the Rule 00 – Rule 05 test posts, to replace most manual testing.
- [ ] **Live Preview on WordPress.org:** `assets/blueprints/blueprint.json` with a sample post (Rule 00) so visitors can try BEARS in the browser.

---

## Later (not 1.2)

- Site-wide scan and overview page.
- Batch repairs with an approval queue (possible Pro feature).

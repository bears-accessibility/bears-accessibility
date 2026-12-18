# BEARS 1.2.0 – Architecture and developer guide

> The code base is **JavaScript (JSX)**, compiled by `wp-scripts` (Babel). TypeScript is not used; `wp-scripts` would compile `.ts/.tsx` files too, so files can be migrated one by one later if needed.

## Layers

```
Editor (browser)                               WordPress (PHP)                         Provider
─────────────────────────────────────────      ─────────────────────────────────       ─────────
src/js/rules/*            rules                includes/ai/class-rest-controller.php
  ├ deterministic detection (instant)          POST /bears-accessibility/v1/ai/{task}
  └ fixComponent (repair form)                       │
src/js/audit/*            batch AI audits      includes/ai/class-ai-service.php
  collectors → 1 request per audit type ────►    timeout, failover, JSON schema,   ──► wp_ai_client_prompt()
  store (result + content hash)                  transient cache                         (Connectors → Gemini…)
src/js/ai/client.js       queue (2 parallel),  includes/ai/tasks/*
  retry (2 s, 6 s + jitter), cache               prompt + schema + validation per task
```

## Request budget

Checking every heading, link and passage with a separate AI call does not scale (cost, latency, 503/429 errors). BEARS uses a funnel instead:

| Level | What runs | Cost | When |
|---|---|---|---|
| 1. Local pre-filter | heuristics in `core/links.js`, `core/language.js`, `audit/collectors.js` | 0 requests | continuously, on every edit |
| 2. Batch AI audit | `audit-links`, `audit-headings`, `audit-language`, `audit-tables` | **max. 4 requests in total**, candidates only | "Run AI content check" button |
| 3. Incremental re-run | only items whose content hash changed are re-sent | 0–4 requests | subsequent runs |
| 4. Single-item suggestion | `alt-text`, `alt-shorten`, `table-caption`, single-item `audit-links` | 1 request per click | inside a fix form |

A batch response returns **both the verdict and the suggestion**, so there is no separate "detect" and "repair" round.

## Adding a rule

1. **JS rule:** `src/js/rules/MyRule.jsx`
   ```js
   const MyRule = (block, iframeBody, ctx) => {
     // ctx.doc:   buildDocumentContext (textOf, surroundingText, nearestHeading, sectionExcerpt…)
     // ctx.audit: batch AI results (getFreshResult(ctx.audit, "audit-key", id, hash))
     if (!problem) return null;
     return { severity: SEVERITY.WARNING, what, why, fixComponent: <Fix … />, block };
     // or several problems: return [ {...}, {...} ]  (give each a unique `key`)
   };
   MyRule.usesContext = true;
   export default MyRule;
   ```
2. Register it in `src/js/rules/BlockRuleCollection.js`: `export { default as MyRule } from "./MyRule";`
3. **If AI is needed:** add `includes/ai/tasks/class-my-task.php` (extend `Task`: `id()`, `system_instruction()`, `schema()`, `prepare()`, `validate()`) and register it in the `Rest_Controller` constructor or via the `bears_accessibility_ai_tasks` filter.
   - Single item: call `useAiTask("my-task")` in the fix component.
   - Many items: add a collector to `src/js/audit/collectors.js` and an entry to `AUDITS`.
4. Tests: `src/js/__tests__/` (`npm run test:unit`).

## Sidebar UI

The panel answers two questions: **what is left** (red, yellow, blue) and **what is done** (green = fixed, gray = marked as not a problem).

- **Fixed top** (`SideBar.jsx`, height fitted to the editor by `useFitHeight`; below 700 px window height the whole panel scrolls instead):
  - `Summary.jsx`: "To do | Fixed | Dismissed" numbers, settings cog, a progress bar with whole-device-pixel segments, and the counts per severity.
  - `AuditPanel.jsx`: one AI row with three clear states (not checked / checking / complete) plus "changed since" and "failed"; the button keeps the focus while checking.
  - `IssueNav` (in `IssueCard.jsx`): severity, "3 / 9 · Category", ‹ › and the "Fix later" clock.
- **Scrolling area:** the issue card, then "More to do", "Fix later (N)" and "Done (N)". With nothing left: `AllClear.jsx` (or `LaterLeft` when only postponed issues remain – no congratulations), the AI invitation and a note that automated checks cannot find everything.
- **Issue card (`IssueCard.jsx`):** title, optional facts list (`problem.facts`), impact sentence, affected text, "Why it matters", then a "Recommended fix" section with the rule's fix form. On narrow screens `ContextPreview` shows the issue in its context.
- Titles, impact sentences, categories and WCAG references come from `core/ruleMeta.js`; a rule can override `title`, `impact`, `thumbnail`, `mark`, `facts` per problem.
- **Counting:** "Fixed" only counts issues that disappeared because they were fixed in this session; issues marked "not a problem" are counted as dismissed (`core/markEvents.js`). Postponed issues stay in "To do".

## Severities

| severity | meaning | blocks saving? |
|---|---|---|
| `error` | deterministic, certain WCAG failure (missing alt, empty link, missing table header) | yes |
| `warning` | likely failure, needs human judgement (generic link text, suspicious alt) | no |
| `suggestion` | AI or heuristic improvement proposal | no |

Classification rule: **error** = certain WCAG A/AA failure that a deterministic rule can prove; **warning** = probable failure that depends on context; **suggestion** = improvement beyond the minimum, or found by the AI. The AI can never produce an `error`.

Previously every detected issue locked saving. With uncertain AI findings this is not acceptable, so only `error` locks. **Behavior change:** `ImgAltLength`, `TableCaption`, `HeadingLength`, `SmallFontSize` (no WCAG requirement), `HeadingSequence` and `HeadingStartAtH2` (structure best practice, should not block saving) are now `warning`.

## Two languages, never mixed

| What | Language | Source |
|---|---|---|
| BEARS interface, rule texts, AI "reason" explanations | **admin UI language** of the editing user | `get_user_locale()` → `ui_lang` sent with every AI request |
| Everything inserted into the page: alt text, link text, heading, caption, lang markup baseline | **content language** | element `lang` → post/site language → detected from the text if the setting is clearly wrong (`contentLanguage()`, `resolveLanguage()`) |

Example: English admin editing a Hungarian page → English sidebar and English explanations, Hungarian suggestions. And the other way round.

## Language (step 0 of every text-generating rule)

`core/language.js → resolveLanguage()`:

1. element-level `lang` on the block or an ancestor block (the editor iframe's `<html lang>` is ignored – it reflects the **admin UI** language);
2. post language (Polylang / WPML / `bears_accessibility_post_language` filter), otherwise the site language (`get_bloginfo('language')`);
3. otherwise detection from surrounding text (stop-word based, no dependency);
4. if the configured language reliably differs from the text language → warning + `PageLanguage` rule.

## Reliability (503, cURL error 28, retired models)

- **Timeout:** the core default is 30 s, which vision calls often exceed. BEARS sets `RequestOptions::setTimeout()` per task (text 45 s, vision 75 s).
- **Smaller image:** the `large` (≈1024 px) size is sent, not the original upload.
- **Model selection order:** (1) successor learned from an earlier "model retired" error, (2) `text_models` / `vision_models` from the BEARS settings, (3) if none are configured, the preferred models of the WordPress AI plugin – the same list the Media Library "Generate Alt Text" uses, (4) WordPress default selection.
- **Failover:** on 503/429/timeout the next attempt is used. On a retired model (404 "no longer available … use models/xyz") the successor named in the error is tried immediately and remembered (`bears_accessibility_ai_learned_models` option).
- **Retry:** client-side (2 s and 6 s with jitter), so a single PHP request never waits for several timeouts in a row. Retired-model errors are not retried.
- **Cache:** server-side transients (same prompt + image → no new request), client-side memory.

### Settings → BEARS

WordPress 7.0 has no UI for provider/model priority (core ticket #65358): without a preference the first matching model of the first registered provider (≈ plugin activation order) wins, and failures are not retried with another provider. The BEARS settings page fills this gap for BEARS requests:

- **Connected AI providers** – listed from the AI Client provider registry (`Model_Catalog`), cached for 12 h, "Refresh model list" button. Only configured providers (with credentials in Connectors) are shown; models are split into text-only and image-capable.
- **Automatic (default)** – learned successor → WordPress AI plugin's preferred models (same as the Media Library) → WordPress default. The resolved chain is shown on the page.
- **Custom order** – preferred model + 2 fallbacks, separately for image descriptions (only image-capable models are offered) and for text checks; optional fallback to the automatic chain.
- **Test** buttons – a tiny live request per model (`/bears-accessibility/v1/settings/test`), showing which model answered and how fast, or the provider's error.
- **Advanced** – timeouts; list and reset of automatically learned successor models.

Settings are stored in the `bears_accessibility_ai` option and can still be overridden in code with the `bears_accessibility_ai_settings` filter.

## Stored AI results (persistence)

Block clientIds change on every editor load, so AI results are keyed by a **content hash** of the item (link + paragraph, heading text, table rows, passage, image key = url + caption + link + nearest heading).

- `src/js/audit/persist.js` builds a snapshot `{ audits: { links: { checked: [hash], results: { hash: result } }, … }, dismissed: [...], ui }` of the items that still exist, debounced 1.5 s.
- Saved with `POST /bears-accessibility/v1/audit-cache/{post_id}` (capability `edit_post`) into the `_bears_ai_audit` post meta (format version `v`, max. 300 KB, max. 500 dismissals). A plain `update_post_meta`: no revision, the post is not marked as changed.
- PHP prints it into the editor settings (`auditCache`); the audit store starts from it (`restored`, `dismissed`).
- An unchanged item finds its earlier result by hash; a changed one counts as "changes since the last check" and only these are re-sent ("Check changes"). "Check again" re-sends everything.
- `ui` records the admin language of the stored `reason` texts; after an admin-language change the reasons are dropped on restore (suggestions are in the content language and stay).
- AI severities: a result may raise a suggestion to a warning, never lower an error.

## Additions in 1.2

- `core/genericWords.js`: multilingual lists of generic alt words and vague headings (rule-based, used with or without AI).
- `ContrastFix.jsx`: shared fix form of the contrast rules (theme palette swatches, closest compliant color with a small margin, live ratio, color picker). `ColorHelper.colorDistance` sorts the swatches.
- Alt text task (version 9): `uncertain_role` and `alt_if_informative`; images of text get a number check (numbers highlighted in the preview, image shown for comparison).
- `rewriteSentence` keeps inline formatting elements that cover the sentence or the link.
- `Service::run()`: `escalate` moves the first model attempt to the end (after repeated bad rewrites).
- `MeaningUnavailable`: shows the last stored AI results read-only when AI is off.
- `core/legacyDecorative.js`: moves the old `bears_accessibility_isDecorativeImage` flag to core `isDecorative`; `decorativeAttributes` writes only the core flag where core has one.
- Screen reader flow: the issue card's navigation stays mounted while paging (only the content is keyed), so focus stays on the arrow and the position is announced (`core/countPhrase.js` adds the Hungarian article and suffix); after a fix the next title is focused with "Fixed. N unfixed issues left, the next one:" as hidden text; card notices do not announce themselves; AI progress is announced by `AiStatus`.

## Fix form conventions (1.3)

Every issue card's fix form follows the same order and the same three button levels (as in WordPress):

1. explanation, inputs and choices – short options as chips (`.bears-choice`, `aria-pressed`), longer described options as a `RadioControl`;
2. **primary** (`ApplyButton`, filled): the suggested fix;
3. **secondary** (outlined): another way to fix or a helper step that changes or prepares the content (e.g. "Replace with a Spacer block", "Choose a captions file", "Write a new link text instead");
4. **tertiary** (text button): leave it as it is (`ReviewedButton`, "This is not a problem here"). Postponing is not on the card: "Fix later" sits in the navigation row.

All actions are full width and centered, with an 8 px gap; long labels wrap.

## Additions in 1.4

- **Seven checks with optional AI** (`rules/TableHeaderCell.jsx`, `PageTitle.jsx`, `SectionHeadings.jsx`, `Abbreviations.jsx`, `SensoryInstructions.jsx`, `AudioTranscript.jsx`, `ReadingLevel.jsx`). Detection is rule-based and lives in pure, unit-tested helpers: `core/checks14.js`, `core/wordlists.js` (en, hu), `core/readability.js`, `core/textedit.js` (replace text inside one text node, keeping links).
- **AI tasks** in `includes/ai/tasks/class-content-tasks.php`: `header-cells`, `page-title`, `section-headings`, `abbreviation`, `sensory-rewrite`, `simplify` (keeps every number of the original), `transcript`. All on demand, one item, content-language output. `transcript` sends a Media Library recording (at most 20 MB / about 15 minutes) and runs only on models whose input modalities include audio (`Model_Catalog::audio_models()`, `Service::audio_attempts()`); the editor learns from the stored model list whether such a model exists (`ai.audio`: true, false or null = not known yet).
- **Page-level checks** (PageTitle, like PageLanguage) are reported on the first block; a generic title can be dismissed (`page-title` audit key).
- **Card content is keyed by the problem and its facts**, so a changed problem of the same block (the next sensory phrase, an emptied transcript section) always gets a fresh form. Cards about a part of the page (`blocks`) outline every block of it.
- **Judgment calls** (SectionHeadings, Abbreviations, SensoryInstructions, AudioTranscript, ReadingLevel) offer "This is not a problem here"; the sidebar then announces "Dismissed", not "Fixed".
- **SensoryInstructions** asks only for the name of the thing; `withName()` (`core/wordlists.js`) adds it in quotes before the noun and keeps the color or position. The `sensory-rewrite` task returns the name separately and never a placeholder.
- **SectionHeadings** inserts H2/H3 under the page title or an H2 and a sibling under an H3 or deeper (`insertedHeadingLevel()`); text in a `core/details` block is not counted.
- **AI results**: `AiStatus` scrolls the card to the Apply button when a suggestion arrives (focus stays; no animation with reduced motion); `AiButton done` shows "New suggestion with AI".

## Additions in 1.3

- **Ten rule-based checks** (`rules/TextStructure.jsx`, `rules/Media.jsx`, `rules/NameRoleValue.jsx`, `rules/ButtonContrast.jsx`), with pure helpers in `core/contentChecks.js` (list, underline, links, iframes, justification, media, GIF frame and loop parsing) and unit tests.
- **Marks:**
  - "This is not a problem here" (rule-based): since 1.3.1 in `_bears_reviewed` post meta via `POST /reviewed/{id}` (saved at once – a decision, not a content change), `"Rule:fingerprint"`, invalid when the block content changes (`core/reviewed.js`). 1.3.0 marks in the `bears_accessibility_reviewed` block attribute are still read; "Restore" removes both.
  - AI dismissals: in `_bears_ai_audit`, by content hash.
  - "Fix later": `_bears_postponed` post meta via `POST /postponed/{id}` (saved at once, no revision), keyed by problem key without the block id + block fingerprint (`core/postponed.js`).
- **Saving is never blocked.** `PublishCheck.jsx`: pre-publish panel and a snackbar after updating a published post, both naming all remaining issues.
- **AI requests:** one provider per attempt (`using_provider`), a retry without temperature when another model answered, "Check again" bypasses the response caches (`fresh`).
- **Settings page:** status list, test result labels and plain explanations of provider errors (`Settings_Page::explain`).
- **Site editor:** the panel only shows a note for templates (planned for 1.5).

## Uninstall

`uninstall.php` removes the options (`bears_accessibility_ai`, `bears_accessibility_ai_learned_models`, `bears_accessibility_no_temperature`), the `_bears_ai_audit`, `_bears_postponed` and `_bears_reviewed` post meta and the `bears_ai_*` / `bears_accessibility_*` transients, on every site of a multisite network.

## Open items

- [x] **Core "Mark as decorative"**: verified on WordPress 7.0 – the attribute is `isDecorative` (saved as `alt="" role="none"`). BEARS still looks it up at runtime (`coreDecorativeAttr`); when it exists, only the core flag counts.
- [ ] Parameter format of `using_model_preference()` (string vs. `[provider, model]`) on the installed WordPress version.
- [x] Hungarian translations: `tools/i18n/hu_HU.py` → `python3 tools/i18n/make-translations.py` builds `languages/*.po/.mo/.json`. Bundled files take precedence over an older wordpress.org language pack. The script fails if a new string has no translation.
- [ ] Verify the model listing (`Model_Catalog`) and the vision test against the real Google / OpenAI / Anthropic provider plugins.
- [ ] Optional: also register the tasks as Abilities API abilities (MCP / other plugins).
- [x] 1.2: offer both decorative and informative when the image role is uncertain; color swatches for contrast fixes; remove unused image code.

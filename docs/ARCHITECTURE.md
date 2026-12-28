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

Tested with the Google and OpenAI provider plugins (model listing, image and audio input, `using_model_preference()`).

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
- `core/legacyDecorative.js`: moves the old `bears_accessibility_isDecorativeImage` flag to core `isDecorative`; `decorativeAttributes` writes only the core flag where core has one. On WordPress 7.0 the core "Mark as decorative" attribute is `isDecorative` (saved as `alt="" role="none"`); BEARS looks it up at runtime (`coreDecorativeAttr`), and when it exists only the core flag counts.
- Screen reader flow: the issue card's navigation stays mounted while paging (only the content is keyed), so focus stays on the arrow and the position is announced (`core/countPhrase.js` adds the Hungarian article and suffix); after a fix the next title is focused with "Fixed. N unfixed issues left, the next one:" as hidden text; card notices do not announce themselves; AI progress is announced by `AiStatus`.

## Fix form conventions (1.3)

Every issue card's fix form follows the same order and the same three button levels (as in WordPress):

1. explanation, inputs and choices – short options as chips (`.bears-choice`, `aria-pressed`), longer described options as a `RadioControl`;
2. **primary** (`ApplyButton`, filled): the suggested fix;
3. **secondary** (outlined): another way to fix or a helper step that changes or prepares the content (e.g. "Replace with a Spacer block", "Choose a captions file", "Write a new link text instead");
4. **tertiary** (text button): leave it as it is (`ReviewedButton`, "This is not a problem here"). Postponing is not on the card: "Fix later" sits in the navigation row.

All actions are full width and centered, with an 8 px gap; long labels wrap.

## Translations

The interface is translated into Hungarian (`hu_HU`) and German (`de_DE`, informal "du", following the WordPress glossary). Formal German sites (`de_DE_formal`) get the same files until a formal translation exists.

- Translations live in `tools/i18n/hu_HU.py` and `tools/i18n/de_DE.py` (source string → translation; plurals as tuples).
- `python3 tools/i18n/make-translations.py` extracts the strings from `src/` and `includes/` and writes `languages/bears-accessibility-<locale>.po/.mo` and the script translations (`-<md5 of build/index.js>.json`). It fails with a list if a string has no translation in any language.
- Bundled files take precedence over an older wordpress.org language pack (`load_textdomain`, `load_script_translation_file`).
- Content-language word lists (`core/wordlists.js`, `core/links.js`, `core/genericWords.js`) and the reading level check cover English, Hungarian and German.

## Additions in 1.5.0

- **German:** interface translation, word lists for generic titles, transcripts, link texts and sensory instructions (inflected adjectives, contracted articles such as "im"; a capital word is not a name in German, so only quotes or "mit der Aufschrift" count as naming the thing; `withName()` writes „Name“-Button), and the Amstad reading-ease formula (`180 − ASL − 58.5 × ASW`). Unit tests with a corpus of 25 sentences that must be reported and 25 that must not (`__tests__/german.test.js`).
- **Fix forms:** every input label says what to do ("Type …", "Enter …", "Briefly describe …"); help below a field starts with "For example:". Button labels are verbs. Every "This is not a problem here" button has one sentence above it that says when it applies (`notProblemWhen.jsx`). Choices show text next to their icons.
- **Alt text length** is a sentence (`AltLengthHint.jsx`): empty, fine, or how much too long; screen readers hear it only when the text crosses the limit.
- **Decorative image:** the checkbox explains when to use it; checked, the button reads "Mark as decorative". Linked images do not offer it.
- **Heading levels:** the skipped-level and possible-heading cards explain levels like a table of contents, name the previous heading (`ctx.doc.previousHeading()`) and describe each level ("H3 – part of …"). The vague-heading card shows how the section starts.
- **Underlined text:** choose bold, italic or no emphasis (`replaceUnderlines()`); the underline is always removed and text that is already bold is not wrapped twice.
- **Animated GIF:** "Replace with a still image" draws the first frame on a canvas, uploads it with the editor's `mediaUpload` and swaps the image (alt text kept). Only for files the browser can read.
- **Content language of a single post:** "Mark the content as …" wraps every text of the post in `<span lang>` (`markAllLanguage()`); a post marked as a whole is not reported again (`allMarkedAs()`). The page's own language setting does not change.
- **Images of text without AI** (`ImgTextSuspect`, WCAG 1.4.5, suggestion): asked when the file name, alt text or caption contains a word such as poster, flyer, timetable or programme (en, hu, de). Yes → the text typed by the editor goes below the image (three or more lines become a list); No → "This is not a problem here".
- **Hard-to-read text without AI:** the card shows the longest sentence with the places where it could be split (`longestSentence()`: commas before conjunctions in en, hu, de; every comma in a sentence over 30 words with fewer than two such places).
- **Duplicate link texts:** each card shows "2 of 3 links" and the other destinations.

- **Card length:** the primary button of a fix form is `position: sticky` at the bottom of the card area, so it stays visible while its form is on screen. A not-ready button looks inactive (`aria-disabled`, still focusable) and says what is missing when clicked. Long quoted text is cut to three lines (`Clamp.jsx`, "Show all of it"); longer help sits in a disclosure (`More.jsx`). The split hint shows short excerpts around each split point instead of the whole sentence. The AI check status puts its button on its own row. The panel refits its height when anything around it changes, so the editor's container never scrolls as well.
- **One card structure:** the card is scrolling content plus a fixed action bar (`ActionBar.jsx`). Content, top to bottom: head (title, facts, impact, "Why it matters"), "Recommended fix", a question when there is one (two or three answers side by side), the preview (one box, change shown top to bottom with ↓), the fields (a dropdown for four or more choices), "Other ways:" (`OptionButton` rows), and last `NotProblem` (one-sentence condition and a gray button). The bar: the AI button's status line (what it does, is doing, did, or why it failed) and `[AI] [primary action]`. `ApplyButton`, `AiButton` and `AiStatus` render into the bar through portals, so rules keep their form code. While the AI works, the card's text fields show a placeholder shimmer (none with reduced motion) and are read-only; new values are briefly marked. The AI button only appears where AI is usable; the AI check line above the cards says when it is not set up. Longer text goes into `More` disclosures.
- **Plain summary:** for text that may not be reworded, the `plain-summary` AI task (or the editor) writes one or two plain sentences that go above the paragraph (WCAG 3.1.5 supplemental content); the paragraph is then marked as reviewed.
- **Vague headings:** the heading audit returns up to two `alternatives`, shown as chips that fill the field.
- **Language picker:** `LanguagePicker.jsx` lists languages by name in the interface language (`Intl.DisplayNames`), the suggested one first; "Other language…" opens a code field.
- **AI:** the alt-text task returns `text_intro` and `text_outro` around a list or table (date, time, address, price), and the title together with its subtitle. The plain-language task gets a sample of the page (`page`) and keeps its form of address (du/Sie, tu/vous, te/ön).
- **Link addresses** in card facts are shortened (`shortHref()`): the path only when the links share a host.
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
- **Site editor:** the panel only showed a note for templates (checked since 1.6).

## Additions in 1.6.0

- **Editor context** (`core/editorContext.js`): `wp_template`, `wp_template_part`, `wp_navigation` and `wp_block` are the "template" context, everything else "content". `readBlocks` also reads the inner blocks WordPress stores outside their parent (template parts, menus); for a page shown with its template only the post content is read.
- **Rule scope:** `Rule.scope = ["content"]` or `["template"]`; no scope means both. `SearchForProblems` filters; rules get `ctx.editorContext`, `ctx.postType` and `ctx.site` (logo, menu titles, template part areas).
- **Detection logic** of the site editor rules is in `core/templateChecks.js`: plain values in, verdict out.
- **AI names** (`ai/NameSuggest.jsx`, task `short-name`): written in the language of the surrounding words (`core/nameContext.js`), the site language as fallback; a name that would leave the problem in place is rejected.
- **AI check results** are stored per template as well, through the same `entity-marks` route.
- **Marks** are stored per edited entity. The site editor uses the `entity-marks` REST route (post meta for posts, one option for theme templates).

## Additions in 1.7.0

- **Custom HTML as virtual blocks** (`core/htmlSource.js`): each checked element becomes a block-like object (`clientId` `<host>~<n>`), so the existing rules and fix forms work on it.
- **Writing back** (`core/blockActions.js`): rules change content only through `useBlockActions()`, which edits the block's HTML for virtual elements (inner content on WordPress 7.1+, the `content` attribute before).
- **Looks** (`core/htmlMeasure.js`): color and size of HTML elements are measured by laying the HTML out invisibly next to the block in the editor canvas.
- **Words within a text** (`core/inlineRuns.js`, `rules/InlineText.jsx`): contrast and size of styled words and phrases.

## Uninstall

`uninstall.php` removes the options (`bears_accessibility_ai`, `bears_accessibility_ai_learned_models`, `bears_accessibility_no_temperature`, `bears_accessibility_template_marks`, `bears_accessibility_template_audits`), the `_bears_ai_audit`, `_bears_postponed` and `_bears_reviewed` post meta and the `bears_ai_*` / `bears_accessibility_*` transients, on every site of a multisite network.

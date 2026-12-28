# BEARS – Architecture and developer guide

The checks themselves are listed in [rule-catalog.md](rule-catalog.md).

## Layers

```
Editor (browser)                                 WordPress (PHP)                         Provider
───────────────────────────────────────────      ─────────────────────────────────       ─────────
core/editorContext.js   blocks of what is
core/htmlSource.js      edited (incl. HTML)
        │
SearchForProblems.js ─► rules/*                  includes/ai/class-rest-controller.php
  ├ rule-based detection (instant)               POST /bears-accessibility/v1/ai/{task}
  └ fixComponent ─► core/blockActions.js               │
audit/*                 AI check                 includes/ai/class-ai-service.php
  collectors → 1 request per audit type ──────►    timeout, failover, JSON schema,   ──► wp_ai_client_prompt()
  store (result + content hash)                    transient cache                       (Settings → Connectors)
ai/client.js            queue (2 parallel),      includes/ai/tasks/*
                        retry, cache               prompt + schema + validation per task
```

Rule-based checks run entirely in the browser. AI is optional (WordPress 7.0+) and runs only on request.

## What is checked: blocks

`readBlocks()` (`core/editorContext.js`) returns one flat, document-ordered list of the blocks being edited.

- **Contexts:** `wp_template`, `wp_template_part`, `wp_navigation` and `wp_block` are the "template" context, everything else is "content". Template parts and menus keep their blocks outside the parent block, so those are read too; for a page shown with its template only the post content is read.
- **Custom HTML as virtual blocks** (`core/htmlSource.js`): each checked element of a Custom HTML block becomes a block-like object (`name`, `attributes`, `clientId` `<host>~<n>`), so the same rules and fix forms work on it. An element keeps its id when others are added or removed. Scripts, styles, SVG, iframes, forms' selects and textareas, and hidden content are skipped.
- **Writing back** (`core/blockActions.js`): rules change content only through `useBlockActions()`. For real blocks it calls the block editor's actions; for virtual ones it edits the host block's HTML (its inner content on WordPress 7.1+, the `content` attribute before).
- **Looks** (`core/htmlMeasure.js`): color and size of HTML elements are measured by laying the HTML out invisibly next to the block in the editor canvas. Nothing in that copy loads or runs.
- **Words within a text** (`core/inlineRuns.js`, `rules/InlineText.jsx`): contrast and size of styled words and phrases, in HTML and in ordinary blocks.

## Rules

`SearchForProblems.js` runs every rule of `rules/BlockRuleCollection.js` on every block. `useProblems.js` gives the same list to the sidebar and to the pre-publish check.

- A context rule (`Rule.usesContext = true`) gets `(block, iframeBody, ctx)`: `ctx.doc` (document context: text, surrounding text, headings), `ctx.audit` (AI check results), `ctx.editorContext`, `ctx.postType`, `ctx.site` (logo, menu titles, template part areas).
- `Rule.scope = ["content"]` or `["template"]` limits where it runs; no scope means both.
- Rules are synchronous and cheap. AI results arrive through `ctx.audit`, or on demand inside a fix component.
- Detection logic lives in pure, unit-tested helpers in `core/` (`checks14.js`, `contentChecks.js`, `templateChecks.js`, `wordlists.js`, `links.js`, `genericWords.js`, `readability.js`, `gifCheck.js`, `textedit.js`).
- Checks that finish later or read the rendered canvas ask for a new scan (`core/recheck.js`).

### Adding a rule

1. `src/js/rules/MyRule.jsx`
   ```js
   const MyRule = (block, iframeBody, ctx) => {
     if (!problem) return null;
     return { severity: SEVERITY.WARNING, what, why, fixComponent: <Fix … />, block };
     // or several problems: return [ {...}, {...} ]  (give each a unique `key`)
   };
   MyRule.usesContext = true;
   export default MyRule;
   ```
2. Register it in `src/js/rules/BlockRuleCollection.js`.
3. Add its category, WCAG reference, title and impact sentence to `core/ruleMeta.js`.
4. In the fix component, change content with `useBlockActions()`, so that it works in Custom HTML too.
5. **If AI is needed:** add a task in `includes/ai/tasks/` (extend `Task`: `id()`, `system_instruction()`, `schema()`, `prepare()`, `validate()`), require it in the main plugin file, and register it in the `Rest_Controller` constructor or through the `bears_accessibility_ai_tasks` filter.
   - One item: call `useAiTask("my-task")` in the fix component.
   - Many items: add a collector to `audit/collectors.js` and an entry to `AUDITS`.
6. Add tests in `src/js/__tests__/`, strings to both dictionaries (see Translations), and a row to the rule catalog.

### Severities

| severity | meaning |
|---|---|
| `error` | certain WCAG A/AA failure that a rule can prove (missing alt, empty link, missing table header) |
| `warning` | likely failure that needs human judgment (generic link text, suspicious alt) |
| `suggestion` | improvement beyond the minimum, or found by the AI |

The AI can never produce an `error`; an AI result may raise a suggestion to a warning. **Saving is never blocked**: `PublishCheck.jsx` names the remaining issues before publishing and after updating a published post.

## Sidebar UI

The panel shows **what is left** and **what is done** (fixed or dismissed).

- **Fixed top** (`SideBar.jsx`; its height follows the editor, below 700 px window height the whole panel scrolls):
  - `Summary.jsx`: "To do | Fixed | Dismissed", settings, progress bar and the counts per severity.
  - `audit/AuditPanel.jsx`: one AI row (not checked, checking, complete, changed since, failed).
  - `IssueNav` (in `IssueCard.jsx`): severity, position and category, previous/next and "Fix later".
- **Scrolling area:** the issue card, then "More to do", "Fix later" and "Done". With nothing left: `AllClear.jsx`.
- **One card structure** (`IssueCard.jsx`): scrolling content plus a fixed action bar (`ActionBar.jsx`). Content: title and facts, impact, "Why it matters", "Recommended fix", a question where there is one, the preview, the fields, "Other ways" (`OptionButton.jsx`), and last "This is not a problem here" with the sentence that says when it applies (`ReviewedButton.jsx`, `notProblemWhen.jsx`). The bar holds the status line and the AI and primary buttons; `ApplyButton`, `AiButton` and `AiStatus` render into it through portals.
- **Button levels** (as in WordPress): primary for the suggested fix, secondary (outlined) for another way, tertiary or gray for leaving it as it is. A button that is not ready stays focusable and says what is missing when clicked.
- **While AI works** the card's text fields are read-only; new values are briefly marked. When AI finds no name, `ai/AiNotFound.jsx` says so and moves focus to the field.
- **Counting:** "Fixed" counts only issues that disappeared because they were fixed in this session; "not a problem" counts as dismissed (`core/markEvents.js`). Postponed issues stay in "To do".
- **Screen readers:** the navigation stays mounted while paging, so focus stays on the arrow and the position is announced (`core/countPhrase.js` adds the Hungarian article and suffix); after a fix the next title is focused; AI progress is announced by `AiStatus`.

### Fix form text

Every input label says what to do ("Type …", "Enter …"); help below a field starts with "For example:". Button labels are verbs.

## AI

### Request budget

A separate AI call for every heading, link and passage does not scale (cost, latency, 503/429 errors), so BEARS uses a funnel:

| Level | What runs | Cost | When |
|---|---|---|---|
| 1. Local pre-filter | rules and `audit/collectors.js` | 0 requests | on every edit |
| 2. AI check | `audit-links`, `audit-headings`, `audit-language`, `audit-tables` | at most 4 requests, candidates only | started by the editor |
| 3. Re-check | only items whose content hash changed | 0–4 requests | later runs |
| 4. Single suggestion | the other tasks, e.g. `alt-text`, `table-caption`, `page-title`, `header-cells`, `section-headings`, `abbreviation`, `sensory-rewrite`, `simplify`, `plain-summary`, `short-name`, `transcript` | 1 request per click | inside a fix form |

A batch answer holds both the verdict and the suggestion, so there is no separate "detect" and "repair" round.

`transcript` sends a Media Library recording (at most 20 MB, about 15 minutes) and runs only on models that accept audio. `simplify` must keep every number of the original; a suggested name that would leave the problem in place is rejected.

### Reliability

- **Timeout:** the core default of 30 s is often too short; BEARS sets one per task (text 45 s, vision 75 s).
- **Smaller image:** the `large` size is sent, not the original upload.
- **Model order:** the successor learned from an earlier "model retired" error, then the models chosen in the BEARS settings, then the preferred models of the WordPress AI plugin, then the WordPress default.
- **Failover:** on 503, 429 or a timeout the next model is tried. A retired model's successor named in the error is tried at once and remembered.
- **Retry:** in the browser (after 2 s and 6 s, with jitter), so one PHP request never waits through several timeouts.
- **Cache:** server-side transients and client-side memory; "Check again" bypasses both.

### Settings → BEARS

WordPress 7.0 has no UI for model priority or failover (core ticket #65358), so BEARS offers it for its own requests (`includes/admin/class-settings-page.php`): connected providers and their models (`Model_Catalog`, cached for 12 h); automatic or custom order, separately for images and text; a live test per model; timeouts; learned successor models. Stored in the `bears_accessibility_ai` option, can be overridden with the `bears_accessibility_ai_settings` filter.

## Stored results and marks

Block clientIds change on every editor load, so stored data is keyed by **content**, not by block id.

| What | Key | Stored in | REST route |
|---|---|---|---|
| AI check results and dismissals (`audit/persist.js`) | content hash of the item | `_bears_ai_audit` post meta (max. 300 KB, 500 dismissals) | `audit-cache/{post_id}` |
| "This is not a problem here" (`core/reviewed.js`) | rule + block fingerprint | `_bears_reviewed` post meta | `reviewed/{id}` |
| "Fix later" (`core/postponed.js`) | problem key without block id + fingerprint | `_bears_postponed` post meta | `postponed/{id}` |

Entities other than the loaded post (site editor) use the `entity-marks` route; theme templates, which are not posts, are kept in an option. Writing marks creates no revision and does not mark the post as changed. A mark stops applying when the block's content changes. A changed item counts as "changes since the last check" and only those are sent again.

## Two languages, never mixed

| What | Language | Source |
|---|---|---|
| Interface, rule texts, AI explanations | **admin language** of the editing user | `get_user_locale()`, sent with every AI request as `ui_lang` |
| Everything inserted into the page: alt text, link text, heading, caption, language markup | **content language** | element `lang`, then post or site language, then detection from the text (`core/language.js`) |

Post language comes from Polylang, WPML or the `bears_accessibility_post_language` filter. If the configured language reliably differs from the text, `PageLanguage` reports it.

## Translations

The interface is translated into Hungarian (`hu_HU`) and German (`de_DE`, informal "du"); `de_DE_formal` gets the German files until a formal translation exists.

- Dictionaries: `tools/i18n/hu_HU.py` and `tools/i18n/de_DE.py` (source string → translation; plurals as tuples).
- `python3 tools/i18n/make-translations.py` extracts the strings from `src/` and `includes/`, writes the `.po`, `.mo` and script translation files into `languages/`, and fails if a translation is missing.
- Bundled files take precedence over an older wordpress.org language pack.
- The content-language word lists and the reading level check cover English, Hungarian and German.

## Development

- The editor code is JavaScript (JSX), built with `wp-scripts`.
- `npm install`, `npm run build` (or `npm start`), `npm run test:unit`.
- `tools/playground/`: a WordPress Playground blueprint with sample content.
- `tools/benchmark/`: runtime measurement of the rule check.

## Uninstall

`uninstall.php` removes the options (`bears_accessibility_ai`, `bears_accessibility_ai_learned_models`, `bears_accessibility_no_temperature`, `bears_accessibility_template_marks`, `bears_accessibility_template_audits`), the `_bears_ai_audit`, `_bears_postponed` and `_bears_reviewed` post meta and the `bears_ai_*` / `bears_accessibility_*` transients, on every site of a multisite network.

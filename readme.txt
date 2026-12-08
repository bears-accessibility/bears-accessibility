=== BEARS – Block Editor Accessibility Repair System ===
Contributors: kristofvarga, csbalazs
Tags: gutenberg, accessibility, repair, tool, a11y
Requires at least: 6.6
Tested up to: 7.0
Requires PHP: 7.4
Stable tag: 1.1.0
License: GPLv2 or later
License URI: https://www.gnu.org/licenses/gpl-2.0.html

A semi-automated, user-approved accessibility repair system for the Gutenberg block editor.

== Description ==
The Block Editor Accessibility Repair System (BEARS) is fully integrated into the WordPress Gutenberg editor and relies on its JavaScript-based architecture.

The rule-based checks run entirely on the client side within the browser and do not perform any background tasks. Server-side code is used only for the optional AI features and their settings page. Upon activation, the plugin appears in the standard WordPress plugin list in the administration panel, and once enabled, it is automatically loaded in the WordPress Gutenberg editor, assisting users whenever they create or modify block-based content and templates.

The core of its functionality is the JavaScript API exposed by WordPress. This interface enables the plugin to access the current blocks within the editor, track their changes in real time, and perform modifications as needed. While the user edits block-based content and templates, the plugin operates continuously and detects accessibility issues in real time. The list of detected issues is dynamically updated, ensuring that new errors appear immediately and resolved ones disappear as soon as they are fixed. This ensures that the user always sees the current accessibility status while editing.

This interaction model enables one-click automation while maintaining human control over all modifications. This user-confirmed automation makes BEARS safer and more flexible than fully automated systems that may alter content without understanding the editorial context. The approach ensures that accessibility improvements are introduced efficiently while respecting the creator's intent.

The operation of the plugin is tightly integrated into the WordPress editorial interface without modifying the template code or the database structure. This architecture ensures that the plugin supports real-time, non-destructive editing while fully respecting the structure and capabilities of the Gutenberg block model. In this context, non-destructive editing means that all changes occur exclusively within the browser-based editing environment, and the content stored in the database is updated only when the user explicitly chooses to save the modifications.

= Optional AI-assisted repairs (WordPress 7.0+) =

If the site runs WordPress 7.0 or newer and an AI provider is configured under Settings → Connectors, BEARS can propose repairs that need an understanding of the content:

* image text alternatives with image role classification (decorative, functional, image of text, complex, informative); images of text can be turned into real text, tables or lists on the page, charts get a data table;
* descriptive link texts – a new link text, turning existing words into the link, or rewriting the sentence around the link;
* heading wording and "is this really a heading" decisions;
* language markup of foreign passages;
* table headers (header row, header column, new header row or layout table) and captions.

Nothing is changed without the editor's approval. AI features are only used when the editor clicks an AI button ("Check meaning with AI", "Suggest with AI"). No content is sent automatically.

Suggestions and anything inserted into the page are written in the language of the content; explanations are shown in the editor's admin language.

= Settings =

Settings → BEARS lets administrators choose the AI models (automatic, or a preferred model with fallbacks separately for images and for text checks), test them, and set timeouts.

== External services ==

When an AI feature is used, BEARS sends the data needed for that single repair to the AI provider the site administrator configured in WordPress (Settings → Connectors), through the WordPress AI Client. BEARS does not contact any service by itself and does not choose the provider.

Data sent, depending on the repair: the image (a resized copy) and its caption, media library title/description and nearby text (alt text); link texts, link targets and the paragraph around them (link texts); headings and a short excerpt of the text below them (headings); paragraphs that may contain foreign-language passages (language markup); the first rows of a table (table header / caption).

The provider's terms of use and privacy policy apply, e.g. for Google Gemini: https://ai.google.dev/gemini-api/terms and https://policies.google.com/privacy , for OpenAI: https://openai.com/policies/terms-of-use and https://openai.com/policies/privacy-policy

== Privacy ==

* The rule-based checks do not store or send anything.
* Results of the AI check are stored per post in the `_bears_ai_audit` post meta (suggestions, verdicts and the issues the editor dismissed), so they are still there after reloading the editor. Saving them does not create a revision and does not change the post content.
* AI responses are cached in transients for a limited time; the list of available models is cached for 12 hours.
* BEARS stores no personal data about visitors and sets no cookies.
* Deleting the plugin (Plugins → Delete) removes all of the above: settings, stored AI results and cached data.

== Installation ==
After downloading and activating the plugin, go to any blog post or page, and the universal-access-alt (accessibility) icon will appear on the SideBar panel on the top right corner. By clicking it, the plugin automatically starts scanning the content for accessibility issues.

== Changelog ==

= 1.1.0 =
* New: optional AI-assisted repairs via the WordPress 7.0 AI Client (Settings → Connectors). One "Check meaning with AI" run checks links, headings, foreign passages and tables in at most four requests; later runs only resend what changed.
* New: AI results are kept per post and restored after reloading the editor; dismissed issues stay dismissed. Changes since the last check are counted and can be checked separately.
* New: image text alternatives with role classification (decorative, functional, image of text, complex, informative). Images of text can be replaced by, or complemented with, real text, a table or a list on the page; charts get a data table in a collapsible details block; numbers in the suggestion are flagged for checking.
* New: link text rule (generic text, URL as text, duplicates, file links, new tab) with three repair modes: new link text, existing words as the link, or the sentence rewritten by AI. Repetitions of the surrounding sentence are rejected, also in inflected forms. The "opens in a new tab" note is added in the content language.
* New: table header repair with four options – first row as header, first column as header, new header row with column labels, or layout table – with the AI-recommended option preselected. Layout tables are not asked for a caption.
* New: heading content checks (vague, generic or too long headings, "possible heading" paragraphs) with a before/after preview of the heading level and text.
* New: language of parts (lang markup for foreign passages) and page language mismatch warning.
* New: Settings → BEARS – automatic model selection or a custom preferred/fallback order per task, with a live test button. Models that do not accept a temperature setting are detected and remembered.
* New: compact sidebar – Structure (rule-based) and Meaning (AI) status, issue cards sorted by severity with plain-language title, impact, thumbnail and collapsible details with WCAG reference.
* New: severities (error / warning / suggestion); only errors block saving. AI may raise a suggestion to a warning but never lowers an error.
* New: suggestions are always written in the content language, explanations in the admin language.
* New: closest compliant colour button for contrast issues.
* New: bundled Hungarian translation.
* New: uninstall cleanup of options, post meta and transients.
* Fix: the decorative image flag is now registered, so it survives saving.
* Fix: header row conversion no longer mutates block state and creates real th cells.
* Fix: fix forms reset when moving to another issue.

= 1.0.2 =
* Changed the Apply, Next, Previous buttons alignment.
* Renamed js files to jsx.
* Outsource the apply button to a seperate jsx file.


= 1.0.1 =
* Fix: Corrected script translation initialization to properly load language packs in the block editor.
* Fix: CSS Flex alignment for the bottom buttons.

= 1.0.0 =
* Initial release.
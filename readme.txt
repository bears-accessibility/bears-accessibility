=== BEARS – Block Editor Accessibility Repair System ===
Contributors: kristofvarga, csbalazs
Tags: accessibility, a11y, wcag, alt text, block editor
Requires at least: 6.6
Tested up to: 7.2
Requires PHP: 7.4
Stable tag: 1.2.0
License: GPLv2 or later
License URI: https://www.gnu.org/licenses/gpl-2.0.html

Finds accessibility problems while you edit in the block editor and fixes them with one click – rule-based checks plus optional AI suggestions.

== Description ==

BEARS checks your posts and pages **while you write them** in the block editor, explains each problem in plain language, and offers a one-click fix. You always see a preview first, and nothing is changed without your approval.

It is made for everyday editors, not accessibility experts: no reports to read, no settings to learn. Open the BEARS panel, go through the cards, and press Apply.

= What BEARS checks =

* **Images** – missing, too long, file-name-like or generic alternative text; decorative images; linked images without a description.
* **Links** – empty links, "click here" and "Read more" texts, URLs as link text, the same text leading to different pages, file links, links opening a new tab.
* **Headings** – empty or too long headings, a second H1, skipped heading levels, vague headings, paragraphs that look like headings.
* **Tables** – missing header row or column, missing caption, layout tables.
* **Text** – too small font size, too low colour contrast for normal and large text.
* **Language** – passages in another language without language markup, page language mismatch.

Each check is mapped to a WCAG 2.2 success criterion, which you can read in the card's details.

= How it works =

* The BEARS icon appears in the top-right corner of the editor. The panel shows two lines: **Structure** (rule-based checks, updated as you type) and **Meaning** (optional AI check).
* Issues are shown as cards, most important first: **errors** (must be fixed before saving), **warnings** and **suggestions**.
* Every fix shows what the content will look like afterwards. The change happens only in the editor; the post is updated when you save it.
* Dismissed issues and AI results are remembered for each post, so you can continue where you left off.

= Optional AI suggestions (WordPress 7.0+) =

Some questions need an understanding of the content: Is this link text meaningful? Is this heading vague? What does this image show? If an AI provider is set up in WordPress under **Settings → Connectors**, BEARS can help with:

* **Image text alternatives** – BEARS first decides the image's role (decorative, link or logo, image of text, chart, photo) and writes a description to match. The text of an image of text can be placed on the page as real text, a table or a list; charts get a data table.
* **Link texts** – a new link text, making existing words the link, or rewriting the sentence around the link.
* **Headings** – clearer wording, or whether a paragraph should really be a heading.
* **Tables** – which header option fits, column names and a caption.
* **Language** – finding passages in another language.

AI runs only when you click an AI button, and you approve every suggestion. Without AI, all rule-based checks keep working.

= Two languages, never mixed =

Explanations follow your **admin language**, while everything inserted into the page (alternative texts, link texts, headings, captions, the "opens in a new tab" note) is written in the **language of your content**. A Hungarian translation is included.

= Settings =

Under **Settings → BEARS** administrators can choose the AI models (automatic, or a preferred model with fallbacks, separately for images and text), test them with one click, and set timeouts.

= Source code and contributing =

BEARS is developed in the open on GitHub: https://github.com/bears-accessibility/bears-accessibility – bug reports, ideas and pull requests are welcome.

The editor script in the `build` folder is compiled from the uncompressed source in the `src` folder, which is included in the plugin. To rebuild it, run `npm install` and `npm run build` in the plugin folder.

== Installation ==

1. Install the plugin from **Plugins → Add New**, or upload the zip under **Plugins → Add New → Upload Plugin**.
2. Activate it.
3. Open any post or page in the block editor and click the accessibility icon in the top-right corner.
4. Optional: to use AI suggestions on WordPress 7.0 or newer, set up an AI provider under **Settings → Connectors**, then check the models under **Settings → BEARS**.

== Frequently Asked Questions ==

= Does BEARS change my content automatically? =

No. BEARS only suggests fixes. Every change is shown first and applied only when you press Apply, and it is saved only when you save the post.

= Do I need AI to use BEARS? =

No. All rule-based checks and fixes work without AI and on WordPress 6.6 or newer. AI adds suggestions that need an understanding of the content.

= Which AI providers can I use? =

Any provider supported by the WordPress AI Client and set up under Settings → Connectors (for example Google, OpenAI or Anthropic). BEARS does not contact any service by itself.

= Is my content sent anywhere? =

Rule-based checks run in your browser and send nothing. When you click an AI button, only the parts needed for that check are sent to the AI provider you set up. See "External services" below.

= Does BEARS make my site fully accessible? =

No tool can guarantee that. BEARS catches common problems in the content you write in the block editor. It does not check your theme, menus or plugins, and some questions (for example whether a description is accurate) still need your judgement.

= Will it slow down my site? =

No. BEARS only runs in the editor; nothing is loaded for visitors.

= Can I check older posts? =

Yes. Open the post in the block editor and BEARS checks it right away.

== Screenshots ==

1. The BEARS panel: Structure and Meaning status, and an issue card with a one-click fix.
2. Link text repair with a preview of the sentence after the fix.
3. Image text alternative written by AI for an image of text, with options to place the text on the page.
4. Table header repair with four options and the AI-recommended one preselected.
5. Settings → BEARS: model selection and test buttons.

== External services ==

When an AI feature is used, BEARS sends the data needed for that single check to the AI provider the site administrator set up in WordPress (Settings → Connectors), through the WordPress AI Client. BEARS does not contact any service by itself and does not choose the provider.

Data sent, depending on the check: the image (a resized copy) with its caption, media library title and description and nearby text (alternative text); link texts, link targets and the paragraph around them (link texts); headings and a short excerpt of the text below them (headings); paragraphs that may contain foreign-language passages (language markup); the first rows of a table (table header and caption).

The provider's terms of use and privacy policy apply, for example for Google Gemini: https://ai.google.dev/gemini-api/terms and https://policies.google.com/privacy , for OpenAI: https://openai.com/policies/terms-of-use and https://openai.com/policies/privacy-policy , for Anthropic: https://www.anthropic.com/legal/commercial-terms and https://www.anthropic.com/legal/privacy

== Privacy ==

* The rule-based checks do not store or send anything.
* AI check results are stored per post in the `_bears_ai_audit` post meta (suggestions, verdicts and dismissed issues), so they are still there after reloading the editor. Saving them does not create a revision or change the post content.
* AI responses are cached in transients for a limited time; the list of available models is cached for 12 hours.
* BEARS stores no data about visitors and sets no cookies.
* Deleting the plugin (Plugins → Delete) removes its settings, stored AI results and cached data.

== Changelog ==

= 1.2.0 =
* New: numbers read from an image of text (times, phone numbers, prices) are highlighted in the preview, next to a large copy of the image, so they can be checked before applying.
* New: when the AI is unsure whether an image is decorative or informative, BEARS asks you; unticking "Decorative image" fills in the description the AI prepared.
* New: contrast fix offers the readable colours of your theme, the closest compliant colour and the live contrast ratio.
* New: font size fix offers the sizes of your theme as buttons, starting from 16 px.
* New: vague headings ("More information", "Details") and generic alt texts ("image", "photo") are recognised without AI too, in several languages.
* New: link sentences keep their bold or italic formatting when rewritten by AI.
* New: if one AI model keeps giving unusable rewrites, BEARS asks another one.
* New: with AI turned off, the results of the last AI check stay visible (read-only).
* New: the text alternative length check also covers Cover and Media & Text blocks.
* Improved: one AI count in the panel, and every card with AI advice is marked "AI".
* New: a short note in the panel when suggestions are written in another language than the interface.
* Improved screen reader and keyboard use: paging keeps focus on the arrow and announces the issue; after a fix you hear "Fixed", how many issues are left and the next one; AI progress is announced; info boxes no longer interrupt.
* Improved: the focus ring appears only for keyboard users.
* Old BEARS "decorative" marks are moved to the WordPress decorative setting where WordPress has one.
* Removed unused code.

= 1.1.2 =
* Accessibility of the BEARS panel: after a fix, keyboard focus moves to the next issue (or to the status line when none is left) and screen readers hear how many issues remain.
* Accessibility of the BEARS panel: paging between issues moves focus to the new issue's title; the previous/next buttons stay reachable by keyboard at the first and last issue.
* Better text contrast in the status line when AI is not available.

= 1.1.1 =
* Tested with WordPress 7.2.
* Settings page script moved to its own file (WordPress.org Plugin Check).
* Translations are loaded by WordPress; the bundled Hungarian translation is still included.
* No hidden files in the plugin package.

= 1.1.0 =
* New: optional AI suggestions via the WordPress 7.0 AI Client (Settings → Connectors). One "Check meaning with AI" run checks links, headings, foreign passages and tables in at most four requests; later runs only resend what changed.
* New: AI results are kept per post and restored after reloading the editor; dismissed issues stay dismissed.
* New: image text alternatives based on the image's role (decorative, functional, image of text, complex, informative). Images of text can be replaced by, or complemented with, real text, a table or a list; charts get a data table in a collapsible block.
* New: link text check (generic text, URL as text, duplicates, file links, new tab) with three repair modes: new link text, existing words as the link, or the sentence rewritten by AI. The "opens in a new tab" note is added in the content language.
* New: table header repair with four options – first row, first column, new header row with column names, or layout table.
* New: heading content checks (vague, generic or too long headings, paragraphs that look like headings) with a before/after preview.
* New: language of parts and page language checks.
* New: Settings → BEARS – automatic or custom model order per task, with a test button.
* New: compact panel with Structure and Meaning status; issue cards sorted by severity with plain-language explanations and WCAG references.
* New: severities (error / warning / suggestion); only errors block saving.
* New: closest compliant colour button for contrast issues; font size fix starts from a readable 16 px.
* New: Hungarian translation.
* New: uninstall removes settings, post meta and cached data.
* Fix: the panel reappears immediately after leaving the code editor.
* Fix: the decorative image flag survives saving.
* Fix: header row conversion creates real header cells.

= 1.0.2 =
* Changed the alignment of the Apply, Next and Previous buttons.
* Renamed JS files to JSX.
* Moved the Apply button into a separate component.

= 1.0.1 =
* Fix: script translations are loaded correctly in the block editor.
* Fix: flex alignment of the bottom buttons.

= 1.0.0 =
* Initial release.

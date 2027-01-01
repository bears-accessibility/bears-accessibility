# BEARS – Block Editor Accessibility Repair System

A WordPress plugin that helps editors make their content accessible while they write. BEARS checks posts, pages and site templates in the block editor and the site editor, explains each problem in plain language and fixes it with one click – no accessibility expertise needed.

## How it helps

- **Finds problems as you write** – missing alternative texts, low contrast, empty table headers, unclear link texts, skipped headings and more, each mapped to WCAG 2.2.
- **Fixes them in the content** – every fix says what it will change and is applied with one click; it stays in the post, nothing is added to the published page.
- **Helps with the hard parts using AI** – alternative texts, link texts, headings, captions, transcripts of recordings and clearer wording. BEARS checks the suggestions with its rules (for example, a clearer version keeps every number), and you approve them.
- **Works without AI too** – all rule-based checks run in the browser without sending anything anywhere. AI (WordPress 7.0+) uses the provider you connect in WordPress.

BEARS supports accessibility work; it does not replace an expert review or testing with assistive technology.

Version: **1.8.3** · Requires WordPress 6.6+ (AI features: 7.0+) · PHP 7.4+ · License: GPLv2 or later

## What it checks

| Area | Checks | Fix | AI |
|---|---|---|---|
| Images | missing, too long, file-name-like or generic alt text; linked image without alt; decorative image with alt; pictures inside text; featured image; Classic galleries; text on a Cover picture | write / shorten alt, mark decorative | role (decorative, functional, image of text, complex, informative) and alt text; images of text become real text, a table or a list; charts get a data table; alt texts that do not match their image |
| Links | empty, generic ("click here", "Read more"), symbols only, URL or file name as text, duplicate texts to different targets, file links, new tab, links to a missing anchor, duplicate anchor names, "read more" in post lists | new link text, existing words as the link, or the sentence rewritten | meaningful-in-context check and suggestions |
| Headings and structure | empty, too long, H1 in the content, skipped levels, vague or generic heading, paragraph that looks like a heading, long text without headings, empty or generic page title | change level, make it a paragraph / heading, new wording, insert a heading, set the title | wording, "is this a heading" decision, where headings belong, page title |
| Tables | no header, empty header cell, no caption | first row / first column as header, new header row, layout table; header text; caption | which option fits, column labels, empty header texts, caption |
| Text | too small font size, contrast of normal and large-scale text, text that looks like a list, underlined text that is not a link, justified text, empty paragraphs used as spacing, instruction relying on color or position, unexplained abbreviation (AAA), hard-to-read text (AAA), styled Unicode letters, meaning only by color | readable size, theme or closest compliant color; List block; remove underline; left / center / right; Spacer block or removal; name added to the sentence (color or position stays); full form at first use; clearer version | name of the thing, full form of an abbreviation, clearer version that keeps every number |
| Buttons and links | button hard to see against the page (3:1), link or button without an address, empty accordion, tab or Details title, small social icons | theme color with readable text, color picker; set the address or keep only the text | – |
| Media | audio or video playing sound by itself, moving content that cannot be paused (GIF length measured, autoplaying video without controls), video without captions, audio or playlist without a transcript, flashing animation, video without a description, embedded content without a title | autoplay off / controls on, captions file, Transcript section, file or link, iframe title | draft transcript and video captions (audio-capable model) |
| PDF files | a linked PDF | put its content on the page | reads the PDF (up to 5 pages) |
| Language | foreign passages without `lang`, page language mismatch | `lang` markup | detecting foreign passages |

The same checks cover images, headings, links, buttons, text, lists, tables and media written in **Custom HTML** and **Classic** blocks; fixes are made in the content itself. Synced patterns are checked too, and fixed in the pattern. A block whose plugin is not active is reported.

The **Fix** column works without AI; the **AI** column is what AI adds where the rules are not enough.

Severities: **error** (certain WCAG failure), **warning**, **suggestion**. Saving is never blocked; before publishing, BEARS reminds the editor of the remaining issues. Issues can be marked "This is not a problem here" or postponed with "Fix later" (still counted as to do). AI can raise a suggestion to a warning but never lowers an error.

The full list, by WCAG 2.2 success criterion, is in [docs/rule-catalog.md](docs/rule-catalog.md).

## Languages

The interface and the explanations follow the editor's **admin language**; everything inserted into the page (alt text, link text, headings, captions, "opens in a new tab" notes) is written in the **content language**. Hungarian and German translations are bundled. The word lists of the content checks (generic titles, sensory instructions, transcripts, link texts) and the reading level check cover English, Hungarian and German.

## AI and privacy

AI features use the WordPress 7.0 AI Client and the provider configured under **Settings → Connectors** (e.g. Google, OpenAI, Anthropic). BEARS calls no external service by itself, and AI only runs when the editor clicks an AI button. AI transcripts need a model that can listen to audio (e.g. Gemini); BEARS tells the editor when none of the connected models can. Model order, fallbacks and timeouts can be set under **Settings → BEARS**.

AI check results (`_bears_ai_audit`), "Fix later" marks (`_bears_postponed`) and "not a problem" marks (`_bears_reviewed`) are stored per post as post meta, so they survive reloading the editor. Deleting the plugin removes all stored data. See `readme.txt` for the exact data sent to the provider.

## Install

Install **BEARS** from the WordPress.org plugin directory (**Plugins → Add New**, search for "BEARS accessibility"), or download the release zip from GitHub and upload it under **Plugins → Add New → Upload Plugin**. To build from source, clone this repository into `wp-content/plugins/bears-accessibility`:

```bash
npm install
npm run build        # production build into build/
npm run start        # development build with watch
npm run test:unit    # Jest unit tests
python3 tools/i18n/make-translations.py   # rebuild the bundled translations
```

## Documentation

- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) – layers, request budget, adding a rule, languages, persistence
- [docs/rule-catalog.md](docs/rule-catalog.md) – rules mapped to WCAG success criteria
- [readme.txt](readme.txt) – WordPress.org readme and changelog

## Authors

Kristóf Varga and Balázs Csontos

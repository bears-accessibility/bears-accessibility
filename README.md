# BEARS – Block Editor Accessibility Repair System

A WordPress plugin that finds accessibility problems **while you edit** in the block editor and fixes them with one click – always with the editor's approval.

- **Rule-based checks** run in the browser, instantly, without sending anything anywhere.
- **Optional AI checks** (WordPress 7.0+) handle what rules cannot judge: is this link text meaningful, is this heading vague, what does this image show, is this passage in another language.
- **Nothing changes without approval.** Every fix shows a preview, and the post is only saved when you save it.

Version: **1.4.0** · Requires WordPress 6.6+ (AI features: 7.0+) · PHP 7.4+ · License: GPLv2 or later

## What it checks

| Area | Checks | Fix | AI |
|---|---|---|---|
| Images | missing, too long, file-name-like or generic alt text; linked image without alt; decorative image with alt | write / shorten alt, mark decorative | role (decorative, functional, image of text, complex, informative) and alt text; images of text become real text, a table or a list; charts get a data table |
| Links | empty, generic ("click here", "Read more"), URL as text, duplicate texts to different targets, file links, new tab | new link text, existing words as the link, or the sentence rewritten | meaningful-in-context check and suggestions |
| Headings and structure | empty, too long, H1 in the content, skipped levels, vague or generic heading, paragraph that looks like a heading, long text without headings, empty or generic page title | change level, make it a paragraph / heading, new wording, insert a heading, set the title | wording, "is this a heading" decision, where headings belong, page title |
| Tables | no header, empty header cell, no caption | first row / first column as header, new header row, layout table; header text; caption | which option fits, column labels, empty header texts, caption |
| Text | too small font size, contrast of normal and large-scale text, text that looks like a list, underlined text that is not a link, justified text, empty paragraphs used as spacing, instruction relying on color or position, unexplained abbreviation (AAA), hard-to-read text (AAA) | readable size, theme or closest compliant color; List block; remove underline; left / center / right; Spacer block or removal; name added to the sentence (color or position stays); full form at first use; clearer version | name of the thing, full form of an abbreviation, clearer version that keeps every number |
| Buttons and links | button hard to see against the page (3:1), link or button without an address | theme color with readable text, color picker; set the address or keep only the text | – |
| Media | audio or video playing sound by itself, moving content that cannot be paused (GIF length measured, autoplaying video without controls), video without captions, audio without a transcript, embedded content without a title | autoplay off / controls on, captions file, Transcript section, file or link, iframe title | draft transcript of a Media Library recording (audio-capable model) |
| Language | foreign passages without `lang`, page language mismatch | `lang` markup | detecting foreign passages |

Severities: **error** (certain WCAG failure), **warning**, **suggestion**. Saving is never blocked; before publishing, BEARS reminds the editor of the remaining issues. Issues can be marked "This is not a problem here" or postponed with "Fix later" (still counted as to do). AI can raise a suggestion to a warning but never lowers an error.

The full list, by WCAG 2.2 success criterion, is in [docs/rule-catalog.md](docs/rule-catalog.md).

## Languages

The interface and the explanations follow the editor's **admin language**; everything inserted into the page (alt text, link text, headings, captions, "opens in a new tab" notes) is written in the **content language**. Hungarian translation is bundled. The word lists of the 1.4 checks (generic titles, sensory instructions, transcripts) and the reading level check cover English and Hungarian.

## AI and privacy

AI features use the WordPress 7.0 AI Client and the provider configured under **Settings → Connectors** (e.g. Google, OpenAI, Anthropic). BEARS calls no external service by itself, and AI only runs when the editor clicks an AI button. Model order, fallbacks and timeouts can be set under **Settings → BEARS**.

AI check results (`_bears_ai_audit`), "Fix later" marks (`_bears_postponed`) and "not a problem" marks (`_bears_reviewed`) are stored per post as post meta, so they survive reloading the editor. Deleting the plugin removes all stored data. See `readme.txt` for the exact data sent to the provider.

## Install

Download the release zip and upload it under **Plugins → Add New → Upload Plugin**, or clone this repository into `wp-content/plugins/bears-accessibility` and build it:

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

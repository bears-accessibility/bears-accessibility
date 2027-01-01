=== BEARS – Block Editor Accessibility Repair System ===
Contributors: kristofvarga, csbalazs
Tags: accessibility, wcag, alt text, block editor, ai
Requires at least: 6.6
Tested up to: 7.2
Requires PHP: 7.4
Stable tag: 1.8.3
License: GPLv2 or later
License URI: https://www.gnu.org/licenses/gpl-2.0.html

Helps you make your content accessible while you write: finds problems, explains them and fixes them with one click, with AI help.

== Description ==

BEARS helps you make your posts, pages and site templates accessible **while you edit them** in the block editor and the site editor. It explains each problem in plain language and fixes it with one click – no accessibility expertise needed.

* **Finds problems as you write** – missing alternative texts, low contrast, empty table headers, unclear link texts, skipped headings and more, each mapped to WCAG 2.2.
* **Checks Custom HTML and Classic blocks too** – images, headings, links, buttons, text (including its color and size), lists, tables and media written in them are checked like other blocks, and fixes are made in the content.
* **Fixes them in the content** – every fix says what it will change and is applied with one click; it is saved with your content, and BEARS adds no script or overlay to the published page.
* **Helps with the hard parts using AI** – alternative texts, link texts, headings, captions, transcripts of recordings and clearer wording. BEARS checks the suggestions with its rules (for example, a clearer version keeps every number), and you approve them.
* **Works without AI too** – all rule-based checks run in your browser without sending anything anywhere; no account, payment or external service is needed. AI (WordPress 7.0+) uses the provider you connect in WordPress.

BEARS supports accessibility work; it does not replace an expert review or testing with assistive technology.

= What BEARS checks (rule-based, always on) =

* **Images** – missing, too long, file-name-like or generic alternative text; decorative images; linked images without a description; pictures placed inside text; the featured image; text on a Cover picture that is hard to read.
* **Links** – empty links, "click here" and "Read more" texts, texts made only of symbols, URLs and file names as link text, the same text leading to different pages, file links, links opening a new tab, links to a place on the page that does not exist, two places with the same anchor name.
* **Headings and structure** – empty or too long headings, a second H1, skipped heading levels, vague headings, paragraphs that look like headings, accordion, tab and Details titles that are empty, long text without headings, an empty or generic page title.
* **Tables** – missing header row or column, empty header cells, missing caption, layout tables.
* **Text** – too small font size, too low color contrast for normal and large-scale text, text that looks like a list, underlined text that is not a link, justified text, empty paragraphs used as spacing, instructions that rely only on color or position ("click the green button"), unexplained abbreviations, text that is hard to read, styled Unicode letters that not every screen reader can read, words marked only by color.
* **Buttons and links** – buttons that are hard to see against the page, links and buttons without an address, small social icons close to each other.
* **Media** – audio or video that plays sound by itself, moving content that cannot be paused (animated GIFs, autoplaying videos), videos without captions or a description of what only the picture shows, animated images that flash, audio and audio playlists without a transcript, embedded content without a title.
* **Language** – passages in another language without language markup, page language mismatch.
* **Site editor** – in templates, template parts, menus and patterns: unclear menu items, menus without names of their own, the site logo's text, the search button, social icons, the main content area, header and footer.

Each check is mapped to a WCAG 2.2 success criterion, which you can read in the card's details.

= How it works =

* The BEARS icon appears in the top-right corner of the editor. The panel shows what is left to do, what you fixed and what you dismissed, with a progress bar, updated as you type. The optional AI check has its own row.
* Issues are shown as cards, most important first: **errors**, **warnings** and **suggestions**. On a phone, each card also shows where the issue is in the post.
* You can save at any time; your fixes are kept. Before publishing, and after updating a published post, BEARS reminds you if errors are left.
* If a warning does not apply to your content, mark it with "This is not a problem here". If it is a real issue that you will fix later, choose "Fix later": it leaves the queue but stays on the to-do list. Both can be undone at any time.
* Every fix says what it will change, and changed text is shown in a preview. Where there is more than one way, one is recommended and the others are offered as buttons. The change happens only in the editor; the post is updated when you save it.
* Dismissed issues and AI results are remembered for each post, so you can continue where you left off.

= Where AI helps (WordPress 7.0+) =

If an AI provider is set up in WordPress under **Settings → Connectors**, BEARS adds these to the rule-based checks:

* **Image text alternatives** – BEARS first decides the image's role (decorative, link or logo, image of text, chart, photo) and writes a description to match. The text of an image of text can be placed on the page as real text, a table or a list; charts get a data table.
* **Link texts** – a new link text, making existing words the link, or rewriting the sentence around the link.
* **Headings** – clearer wording, or whether a paragraph should really be a heading.
* **Tables** – which header option fits, column names, empty header cells and a caption.
* **Structure and wording** – a page title, headings for a long text, the full form of an abbreviation, the name of a button or box that a sentence points at only by color or position, a clearer version of a hard paragraph (every number, name and date is kept).
* **Language** – finding passages in another language.
* **Transcripts** – a draft transcript of a recording in the Media Library (up to about 15 minutes), with a model that can listen to audio, such as Gemini. You check and correct it before adding it.
* **Video captions** – timed captions from the sound of a video (up to about 15 minutes), with a model that can listen to audio. You correct them, then they are saved to the Media Library and added to the video.
* **PDF files** – the content of a short PDF (at most 5 pages) linked from the page can be placed below the link as headings, text, lists and tables. You compare it with the PDF first; the link stays.
* **Written alternative texts** – the AI check of the page points out a text that does not match its image or says nothing about it.

AI runs only when you click an AI button, its suggestions are checked by the rules where possible, and you approve every one. Without AI, all rule-based checks keep working.

= Languages =

Explanations follow your **admin language**, while everything inserted into the page (alternative texts, link texts, headings, captions, the "opens in a new tab" note) is written in the **language of your content**. Hungarian and German translations are included. The word lists behind some checks (generic titles, sensory instructions, transcripts, link texts) and the reading level check cover English, Hungarian and German.

= Settings =

Under **Settings → BEARS** administrators can choose the AI models (automatic, or a preferred model with fallbacks, separately for images and text), test them with one click, and set timeouts.

= Source code and contributing =

BEARS is developed in the open on GitHub: https://github.com/bears-accessibility/bears-accessibility – bug reports, ideas and pull requests are welcome.

The editor script in the `build` folder is compiled from the uncompressed source code, which is available in the GitHub repository above. To rebuild it, clone the repository and run `npm install` and `npm run build`.

== Installation ==

1. Install the plugin from **Plugins → Add New**, or upload the zip under **Plugins → Add New → Upload Plugin**.
2. Activate it.
3. Open a post or page in the block editor, or a template in the site editor, and click the accessibility icon in the top-right corner.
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

No tool can do that on its own: many accessibility requirements need human judgement, and not every rule can be checked by code. BEARS supports the accessibility work. It catches common problems while you write and helps you fix them, so that an expert review or a test with assistive technology can focus on what needs a person. It checks the content and the site templates, parts, menus and patterns you edit, not the markup added by the theme's PHP files or by plugins.

= Will it slow down my site? =

No. BEARS only runs in the editor; nothing is loaded for visitors.

= Can I check older posts? =

Yes. Open the post in the block editor and BEARS checks it right away.

== Screenshots ==

1. The BEARS panel: to do, fixed and dismissed with a progress bar, the AI check, and an issue card with a one-click fix.
2. Link text repair with a preview of the sentence after the fix.
3. Image text alternative written by AI for an image of text, with options to place the text on the page.
4. Table header repair with four options and the AI-recommended one preselected.
5. Button contrast: compliant colors shown as button previews, or choose another color.
6. Fixed, dismissed and "Fix later" issues, each with a way back.
7. Before publishing: BEARS lists the issues that are still open.
8. Settings → BEARS: status, connected AI providers and model selection, with a test button for each model.

== External services ==

When an AI feature is used, BEARS sends the data needed for that single check to the AI provider the site administrator set up in WordPress (Settings → Connectors), through the WordPress AI Client. BEARS does not contact any service by itself and does not choose the provider.

Data sent, depending on the check: the image (a resized copy) with its caption, media library title and description and nearby text (alternative text); link texts, link targets and the paragraph around them (link texts); headings and a short excerpt of the text below them (headings); paragraphs that may contain foreign-language passages (language markup); the first rows of a table (table header and caption); the values of a column with an empty header cell (header text); the beginning of the post text (page title); the paragraphs of a long text without headings (headings); the paragraph with an abbreviation (full form); the sentence with an instruction relying on color or position and its paragraph (name of the thing); a hard-to-read paragraph (clearer version); for a menu item, social icon or menu name: its current text, address, the title of the linked page on this site, the other menu items and nearby text; for an accordion section or tab without a title (only when you ask): the texts inside it; the audio file from the Media Library with its caption (transcript, only with a model that accepts audio); for the AI check of the page, images that have an alternative text (resized copies) with that text, their caption and the heading above them; the PDF file from the Media Library (only when you ask for its content); the sound of a video, taken out in your browser and sent in short parts (captions; the picture is not sent).

The provider's terms of use and privacy policy apply, for example for Google Gemini: https://ai.google.dev/gemini-api/terms and https://policies.google.com/privacy , for OpenAI: https://openai.com/policies/terms-of-use and https://openai.com/policies/privacy-policy , for Anthropic: https://www.anthropic.com/legal/commercial-terms and https://www.anthropic.com/legal/privacy

== Privacy ==

* The rule-based checks do not store or send anything.
* AI check results are stored per post in the `_bears_ai_audit` post meta (suggestions, verdicts and dismissed issues), so they are still there after reloading the editor. Saving them does not create a revision or change the post content.
* "Fix later" marks are stored per post in the `_bears_postponed` post meta, in the same way.
* "This is not a problem here" marks of rule-based checks are stored per post in the `_bears_reviewed` post meta, at once, without saving the post. (Marks from version 1.3.0, kept in a hidden block attribute, are still read.)
* AI responses are cached in transients for a limited time; the list of available models is cached for 12 hours.
* BEARS stores no data about visitors and sets no cookies.
* Deleting the plugin (Plugins → Delete) removes its settings, stored AI results and cached data.

== Changelog ==

= 1.8.3 =
* Fixed: translate.wordpress.org can read all texts of the plugin.

= 1.8.2 =
* Classic blocks are checked element by element, like Custom HTML: pictures, headings, links, tables, lists, colors, media that plays by itself and galleries. Fixes are made in the Classic content.
* New checks: pictures placed inside text, footnotes, the featured image, two places with the same anchor name, Details blocks without a title, "read more" links in lists of posts, videos in Media & Text blocks, and blocks of plugins that are not active.
* Reports links made only of symbols (such as "»"), file names used as link or alternative text, and File blocks without a name.
* Checks synced patterns and opens the pattern to fix them.
* Fixed: fixes keep line breaks, formatting, links, pictures, anchors and colors. A rewrite that would lose text is not offered.
* Fixed: long texts are sent to the AI whole or in parts, or BEARS says they are too long. Nothing is cut off.
* Fixed: the AI check covers every link, heading, table and long text on the page, and the automatic check on save also works with the BEARS panel closed.
* Fixed: "Recheck" removes suggestions that no longer apply.
* Fixed: dismissals are kept after reloading the editor, also without AI.
* Fixed: locked blocks are not changed, and BEARS says why.
* Fixed: a double click no longer presses a button on the next card.
* Fixed: typing stays fast on long pages. The checks run when you pause.
* Fixed: a text alternative that does not fit its picture is reported once, without also asking to shorten it.
* Fixed: heading level fixes move the headings of the section together, and on page templates without a title one H1 is accepted.
* Fewer false alarms: video covers, headings made of a picture with alternative text, hidden blocks, contrast inherited from a parent block, relative and full addresses of the same page, and words written in capitals for emphasis.
* Recognizes short Hungarian pages.
* BEARS no longer loads on the Widgets and Customizer screens.
* The plugin description is translated. Updated the Hungarian and German translations.

= 1.8.1 =
* Even spacing on all cards of the sidebar.
* Fixed: one undo now removes the title added to embedded content.
* Fixed: AI rewrites for two links with the same text are no longer rejected for keeping those words.
* A file name used as alternative text can only be applied after it is changed.
* Clearer Hungarian texts.
* Updated the German translation.

= 1.8.0 =
* New checks with fixes: styled Unicode letters, links to a missing place on the page, words marked only by color, empty accordion and tab titles, small social icons, flashing animated images, videos where the picture may carry information, and text on a Cover picture.
* AI: title suggestions for accordion sections and tabs without a title.
* AI: captions for videos, the content of a short PDF as blocks, and the AI check points out alternative texts that do not match their image.
* Accordion titles are part of the heading checks, and audio playlists of the transcript check.
* The same card layout for every fix: the recommended way, other ways as buttons, and the main button last.
* An animated image is replaced by a still picture that you see first: one of its frames, or another image.
* A link to a missing place on the page is repointed from a searchable list.
* Fixed: a false contrast error for light text on a dark Cover picture.
* Fixed: text of exactly 24 px counts as large text for contrast.

= 1.7.0 =
* The content of Custom HTML blocks is checked: images, headings, links, buttons, text (including its color and size), lists, tables and media. Fixes are made in the HTML itself.
* Color and size are checked for single words and phrases within a text too.
* Other ways to fix an issue are shown as buttons.
* A clear message and the cursor in the right field when AI cannot suggest a name.
* AI can read images whose address in the HTML starts with "/".
* AI error messages are always shown above the buttons.
* Tidier spacing, icons and button widths in the sidebar.

= 1.6.0 =
* Site editor: BEARS now checks templates, template parts, menus and synced patterns.
* New checks: menu items that do not say where they go, several menus without names of their own, a site logo whose text does not name the site, a search button without text, social icons without a meaningful name, a template without exactly one main content area, and a header or footer not marked as such.
* The AI check of the whole page also works in the site editor, including menu items, and its results are kept for each template.
* AI can suggest a name for a menu item, a social icon or a menu, in the language of the words around it.
* A new name that still does not say where a link goes is not accepted.
* In templates, checks that only make sense for a post or page (page title, language of page, starting at H2) are left out, and heading levels are not guessed across content that WordPress fills in.
* A page shown together with its template is checked for its own content only.
* "Why it matters" links to the matching WCAG quick reference entry for every check.

= 1.5.0 =
* German: the interface is translated (informal "du"; formal German sites get the same texts), and the word lists and the reading level check (Amstad formula) work for German content too.
* Every fix form says what to do ("Type…", "Briefly describe…", "Choose…"), with an example below the field, and every button says what it does.
* "This is not a problem here" has one sentence above it that says when this is the right answer.
* Alternative text length is shown as a sentence: no description yet, fine, or how many characters too long.
* Decorative image: the checkbox explains when to use it. Linked images no longer offer it, because a link is never decoration.
* Heading levels are explained like a table of contents, the card names the previous heading, and a paragraph that looks like a heading offers levels in words ("new main section", "part of …").
* Underlined text can be changed to bold or italic; the underline is always removed.
* Animated GIF: one click replaces it with a still image of its first frame (Media Library images).
* A post written in another language than the site can be marked as a whole, so screen readers read it with the right pronunciation.
* New: without AI, BEARS asks about images whose name suggests text, such as a poster or a timetable, and puts the text you type below the image (WCAG 1.4.5).
* Hard-to-read text: without AI, the card shows the longest sentence and where it could be split.
* Same link text for different places: each card shows "2 of 3 links" and where the other links go.
* Contrast fixes show the names and contrast of the theme colors; alignment choices have text next to their icons.
* One layout for every fix card: the content scrolls, and a fixed bar at the bottom always shows the main button and, where AI can help, an AI button with one line on what it does and what it is doing. Other ways to fix it and "This is not a problem here" (with one sentence on when to use it) come at the end of the card. Longer explanations open on request.
* The lists below the card: More to do, Fix later, Fixed and Dismissed, each only when it has items.
* The top of the panel shows one small mark per issue, in the order of the cards: red, yellow and blue while open, green when fixed, gray when dismissed, outlined when set aside for later. A mark takes you to its card or list.
* The AI check says in one line what it is doing, and an ⓘ explains what it looks for, that it sends the page's text to your AI service, and how it differs from the AI button on a card.
* Vague headings: the AI check offers several headings to choose from.
* Contrast of text and buttons: the current color, the closest readable color and the theme colors side by side with their contrast, any other color from a picker. Font size: a list with the recommended size preselected.
* Hard-to-read text: choose whether the wording may be changed; if not, add a short plain summary above it (by hand or with AI).
* The language of a passage is chosen by name from a list, not typed as a code.
* AI: the text of a poster keeps its title, details (date, time, address) and list apart; plain-language rewrites keep the way the page addresses readers (for example du or Sie).

= 1.4.0 =
* New: empty table header cells (WCAG 1.3.1), with header suggestions from the column values (AI).
* New: empty or generic page title, e.g. "Hello world!" or "New post" (WCAG 2.4.2), with a title suggestion (AI).
* New: long text without headings (WCAG 1.3.1): add a heading where you choose, or let the AI suggest where headings belong.
* New: instructions that rely only on color, shape or position, e.g. "click the green button" (WCAG 1.3.3): give the label of the button or box, and BEARS adds it to the sentence; the color or position can stay. The AI can suggest the name.
* New: audio without a transcript (WCAG 1.2.1): write the transcript in the card (or let the AI draft it from the recording), add a transcript file, or link to a transcript page. An empty Transcript section is reported too.
* New: abbreviations not explained at their first use (WCAG 3.1.4, AAA), with the full form (AI).
* New: text that is hard to read (WCAG 3.1.5, AAA), with writing tips and a clearer version (AI) that keeps every number, name and date.
* Word lists for these checks in English and Hungarian.
* The font size buttons show the size in pixels.
* When an AI suggestion arrives, the card scrolls to it; screen readers are told where it is. AI buttons say "New suggestion" once there is one.
* Link texts: if the new text is already in the sentence, the existing words become the link, so the sentence does not say the same thing twice.
* Links and embedded content in Custom HTML blocks are checked again in WordPress 7.1 and later.

= 1.3.3 =
* The fix forms ask what to write, as a question with an example below, instead of naming the field (e.g. "What should the link say?" instead of "New link text"). Placeholder texts that disappear while typing were removed.
* Table caption: the heading above the table can be used as the caption with one click.
* "This is not a problem here" is also offered where the author may have a good reason: table caption, justified text, very long heading and long text alternative.
* Only "Recommended fix" is bold on the issue cards; questions and labels are regular text, so the order of the card is easier to follow.

= 1.3.2 =
* Fixed: contrast checks read semi-transparent theme colors (e.g. a faint gray surface such as #0a0a0a08) and modern CSS color notations (color(), oklch(), lab(), hsl()) correctly. Before, such backgrounds could be taken for black, which reported readable text as hard to read and suggested light colors.
* Fixed: embedded content without a title in a Custom HTML block was not found in newer WordPress versions.
* Fixed: after making the words of the sentence the link, no second punctuation mark is left behind (e.g. "photos?." is now "photos?").
* Long web addresses on the issue cards break at slashes and dots, and the same value is no longer shown twice.
* Clearer card titles and explanations for every kind of link problem; titles are short and end without a full stop.
* Labels of the fix forms are written in sentence case instead of capitals.
* Button contrast issues are listed under Buttons instead of Links.
* The Done list shows the issue title for dismissed AI suggestions too.
* The short "+N AI" badge next to the number of issues was removed; the AI row shows the result.
* Smaller wording fixes, e.g. "Add (PDF) to the link".

= 1.3.1 =
* "This is not a problem here" is kept at once, without saving the post; it counts as dismissed, not as fixed. Marks from 1.3.0 are still read.
* When you reach the end with unsaved fixes, BEARS reminds you to save, with a Save button. BEARS never saves by itself.
* Only the current issue's block is outlined; outlines of postponed or fixed issues are removed, also when the panel is closed.
* Fixed: after a button color fix the card moved on only at the second click.
* Hungarian wording and quotation marks improved.
* The text contrast rules are named as in WCAG: contrast for normal text and for large-scale text.
* Fixed: the contrast line could touch the "Use the closest compliant color" button.
* Fixed: extra space under one-line rows in the "Fix later" list.
* American English spelling throughout ("color").

= 1.3.0 =
* New checks, all rule-based: paragraphs that look like a list (converted to a List block), underlined text that is not a link, justified text, empty paragraphs used as spacing, links and buttons without an address, embedded content without a title, audio or video that plays sound by itself, moving content that cannot be paused (animated GIFs are measured, autoplaying videos without controls), videos without captions, and buttons that are hard to see against the page.
* New panel layout: what is left, what you fixed and what you dismissed, with a progress bar by severity. The numbers and the AI check stay at the top while the card area scrolls; on low screens the whole panel scrolls.
* New: "Fix later" moves a real issue to the end of the queue. It stays on the to-do list and is remembered for the post.
* New: one "Done" list for fixed issues and issues marked as not a problem, with Restore.
* New: when only postponed issues are left, BEARS says so instead of congratulating.
* New: saving is never blocked. Before publishing and after updating a published post, BEARS reminds you of the remaining issues.
* New: "This is not a problem here" marks are tied to the content: when the block changes, the issue is checked again.
* New: every card has the same structure, with a "Recommended fix" section, before/after previews and short facts (for example site and content language, GIF running time).
* New: on phones, each card shows the issue in its context ("In the post").
* New: the button contrast fix offers theme colors with a preview, the closest color and a free color picker; the text color is adjusted when needed.
* Improved: Settings → BEARS shows a status list, test results as labels, and plain explanations of provider errors (no quota, overloaded, invalid key, retired model).
* Improved: a chosen AI model is really used. BEARS stays with its provider and retries without "temperature" when another model answered.
* Improved: "Check again" asks the AI anew; the AI row says when the last check ran.
* Improved screen reader and keyboard use: the AI button keeps the focus while checking; "Show the issues" goes to the first card.
* The panel is safe in the site editor and explains that templates will be checked in a later version.
* Works fully without AI; the readme says so.

= 1.2.0 =
* New: numbers read from an image of text (times, phone numbers, prices) are highlighted in the preview, next to a large copy of the image, so they can be checked before applying.
* New: when the AI is unsure whether an image is decorative or informative, BEARS asks you; unticking "Decorative image" fills in the description the AI prepared.
* New: contrast fix offers the readable colors of your theme, the closest compliant color and the live contrast ratio.
* New: font size fix offers the sizes of your theme as buttons, starting from 16 px.
* New: vague headings ("More information", "Details") and generic alt texts ("image", "photo") are recognized without AI too, in several languages.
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
* New: closest compliant color button for contrast issues; font size fix starts from a readable 16 px.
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

# BEARS rule catalog

The checks of BEARS, organized by WCAG 2.2 success criterion. Each check runs in the block editor, explains the problem in plain language and offers a fix that the editor approves. AI (optional, WordPress 7.0+) only adds suggestions; every check also works without it unless noted.

Status as of **BEARS 1.8.2**. The version history is in the changelog (`readme.txt`).

- **Since:** the BEARS version in which the check first appeared (1.0 = rule-based base version, 1.1 = first version with the optional AI layer, 1.3 = rule-based checks from the WCAG checklist).
- **Last extended:** the latest version that changed the check or its fix.
- **Where:** the editor the check runs in. **Post:** posts and pages; **Site:** the site editor (templates, template parts, menus, patterns).
- **HTML:** ✓ if the check also covers content written in Custom HTML and Classic blocks, with the fix made in the markup itself; "✓ only" if it checks nothing but Custom HTML and Classic blocks. In HTML, color contrast and font size are measured as the editor shows them, also for single words and phrases within a text (in ordinary blocks too).
- **Role of AI:** what the optional AI adds; "–" means the check and its fix are fully rule-based.

## Implemented checks

| WCAG | Level | What BEARS checks | BEARS rule | Where | HTML | Since | Last extended | Role of AI |
|---|---|---|---|---|---|---|---|---|
| 1.1.1 Non-text Content | A | Image without text alternative; decorative images marked as such | ImgAlt | Post, Site | ✓ | 1.0 | 1.5: explains when an image is decorative; length shown as a sentence | role classification + text alternative |
| 1.1.1 Non-text Content | A | Linked image (functional) without text alternative | ImgAlt | Post, Site | ✓ | 1.1 | – | describes the destination / action |
| 1.1.1 Non-text Content | A | Picture placed inside a text (paragraph, list, table cell, footnote) without a text alternative or not described | InlineImage | Post, Site | ✓ | 1.8.2 | – | text alternative |
| 1.1.1 Non-text Content | A | Featured image without a text alternative; the text is saved to the Media Library | FeaturedImage | Post | – | 1.8.2 | – | text alternative |
| 1.1.1 Non-text Content | A | Classic `[gallery]` pictures without a text alternative in the Media Library | ClassicGallery | Post, Site | Classic only | 1.8.2 | – | – |
| 1.1.1 Non-text Content | A | Text alternative that is a file name, a generic word ("image", "photo") or repeats the caption | ImgAltQuality | Post, Site | ✓ | 1.1 | 1.8.2: camera, phone and screenshot file names | new suggestion |
| 1.1.1 Non-text Content | A | Text alternative too long (over 125 characters) in Image, Cover and Media & Text blocks, unless the AI check finds that it does not fit the picture | ImgAltLength | Post, Site | ✓ | 1.0 | 1.2: Cover and Media & Text | shortens |
| 1.1.1 Non-text Content | A | Site logo whose text is generic or a file name, or missing with no site title | SiteLogoAlt | Post, Site | – | 1.6 | – | – |
| 1.1.1 Non-text Content | A | Written text alternative that does not match the image or says nothing (part of the AI check) | ImgAltMismatch | Post, Site | – | 1.8 | – | AI only: finds it and suggests a text |
| 1.2.1 Audio-only and Video-only (Prerecorded) | A | Audio block or audio embed (Spotify, SoundCloud…) without a transcript nearby, or with an empty Transcript section; adds the transcript written in the card, a transcript file or a link | AudioTranscript | Post, Site | ✓ | 1.4 | 1.8: audio playlists | draft transcript from the recording (audio-capable model) |
| 1.2.2 Captions (Prerecorded) | A | Video block or Media & Text video without a captions track (muted videos are skipped); a Media & Text video is moved into a Video block | VideoCaptions | Post, Site | ✓ | 1.3 | 1.8.2: Media & Text | – |
| 1.2.5 Audio Description (Prerecorded) | AA | Video whose picture may show something that is not said; a written description goes into a collapsible section | VideoDescription | Post, Site | ✓ | 1.8 | – | – |
| 1.3.1 Info and Relationships | A | Styled Unicode letters used as text; replaced by ordinary letters | UnicodeLetters | Post, Site | ✓ | 1.8 | – | – |
| 1.3.1 Info and Relationships | A | Heading levels skipped; content not starting at H2 | HeadingSequence, HeadingStartAtH2 | Post, Site (start at H2: Post) | ✓ | 1.0 | 1.8.2: the headings of a section move together; one H1 where the page template has no title | – |
| 1.3.1 Info and Relationships | A | Empty heading | HeadingContent | Post, Site | ✓ | 1.1 | – | – |
| 1.3.1 Info and Relationships | A | Paragraph that looks like a heading | PossibleHeading | Post, Site | ✓ | 1.1 | 1.5: levels described in words (new main section, part of the previous one) | confirms and suggests the level |
| 1.3.1 Info and Relationships | A | Very long heading | HeadingLength | Post, Site | ✓ | 1.0 | – | – |
| 1.3.1 Info and Relationships | A | Table without header cells (four repair options, incl. layout table) | TableHeader | Post, Site | ✓ | 1.0 | 1.1: four repair options | decides header row / column / layout table |
| 1.3.1 Info and Relationships | A | Table without caption | TableCaption | Post, Site | ✓ | 1.0 | – | caption suggestion |
| 1.3.1 Info and Relationships | A | Paragraph that looks like a list (lines starting with "–", "•" or "1.", or a run of short paragraphs); converted to a List block | PossibleList | Post, Site | ✓ | 1.3 | – | – |
| 1.3.1 Info and Relationships | A | Underlined text that is not a link; replaced by bold, italic or no emphasis | UnderlinedText | Post, Site | ✓ | 1.3 | 1.5: bold or italic instead | – |
| 1.3.1 Info and Relationships | – | Empty paragraphs used as spacing (replaced by a Spacer block or removed) | EmptyParagraph | Post, Site | ✓ | 1.3 | – | – |
| 1.3.1 Info and Relationships | A | Empty table header cell (an empty corner above row headers is allowed) | EmptyHeaderCell | Post, Site | ✓ | 1.4 | – | header text from the column values |
| 1.3.1 Info and Relationships | A | Long text (350+ words, 5+ paragraphs or list items) without headings; collapsible sections (e.g. a Transcript) do not count | SectionHeadings | Post, Site | ✓ | 1.4 | – | where headings belong and what they say |
| 1.3.1 Info and Relationships | A | Header / footer template part rendered as another HTML element | TemplatePartArea | Site | – | 1.6 | – | – |
| 1.4.1 Use of Color | A | Words that differ from the text around them only by color; made bold as well | ColorOnly | Post, Site | Classic only | 1.8 | 1.8.2: Classic blocks | – |
| 1.3.3 Sensory Characteristics | A | Instruction that points at something only by color, shape or position ("click the green button", "the box on the right"); word lists in English, Hungarian and German | SensoryInstructions | Post, Site | ✓ | 1.4 | 1.5: German | name of the thing from the context (BEARS adds it before the noun; the color or position stays) |
| 1.4.2 Audio Control | A | Audio or video block that plays sound by itself | MediaAutoplay | Post, Site | ✓ | 1.3 | 1.8.2: [audio] and [video] shortcodes in Classic blocks | – |
| 1.4.3 Contrast (Minimum) | AA | Contrast for normal text (at least 4.5:1) and for large-scale text (18 pt, or 14 pt bold; at least 3:1) | NormalTextContrast, LargeTextContrast | Post, Site | ✓ | 1.0 | 1.8: Cover blocks judged by their picture and layer | – |
| 1.4.3 Contrast (Minimum) | AA | Text on the picture of a Cover block; the layer over the picture is made stronger | ImageTextContrast | Post, Site | – | 1.8 | – | – |
| 1.4.4 Resize Text | AA | Font size too small | SmallFontSize | Post, Site | ✓ | 1.0 | 1.2: theme font sizes as buttons, from 16 px | – |
| 1.4.5 Images of Text | AA | Image that contains text (poster, timetable): the text can be put on the page as real text, a table or a list | ImgAlt (image of text) | Post, Site | ✓ | 1.1 | 1.2: numbers highlighted for checking | recognizes the text and its structure |
| 1.4.5 Images of Text | AA | Without AI: an image whose file name, alt text or caption suggests text (poster, flyer, timetable, programme) is asked about; the text typed by the editor goes below the image | ImgTextSuspect | Post, Site | ✓ | 1.5 | – | – (with AI, ImgAlt recognizes the text) |
| 1.4.8 Visual Presentation | AAA | Justified text (block alignment or inline style) | JustifiedText | Post, Site | ✓ | 1.3 | – | – |
| 1.4.11 Non-text Contrast | AA | Button background or border against the page background (3:1) | ButtonContrast | Post, Site | ✓ | 1.3 | – | – |
| 2.2.2 Pause, Stop, Hide | A | Animated GIF that runs longer than 5 seconds (frames and loops are measured); autoplaying video without controls | MovingMedia | Post, Site | ✓ | 1.3 | 1.5: GIF replaced by a still image with one click; 1.8: the picture is shown first, another frame or image can be chosen | – |
| 2.3.1 Three Flashes or Below Threshold | A | Animated GIF that flashes more than three times a second (browsers that can read its frames) | MovingMedia | Post, Site | ✓ | 1.8 | – | – |
| 2.4.1 Bypass Blocks | A | Template with no main content area, or more than one | MainLandmark | Site (templates only) | – | 1.6 | – | – |
| 2.4.1 Bypass Blocks | A | Several menus without names of their own | NavigationName | Post, Site | – | 1.6 | – | suggests a name |
| 2.4.2 Page Titled | A | Empty or generic post / page title ("Untitled", "Hello world!", "Új bejegyzés"…) | PageTitle | Post | – | 1.4 | – | title suggestion |
| 2.4.4 Link Purpose (In Context) | A | Generic link text ("click here", "more"), only symbols ("»"), URL or file name as link text, empty link or button, File block without a name | LinkText | Post, Site | ✓ | 1.1 | 1.8.2: symbols, file names, File block; fixes keep formatting and pictures | verdict + new link text or sentence |
| 2.4.4 / 2.4.9 Link Purpose | A / AAA | Same link text leading to different places | LinkText | Post, Site | ✓ | 1.1 | 1.5: position in the group and the other destinations | suggestion |
| 2.4.4 Link Purpose (In Context) | A | Link to a file (PDF, Office) without the file type | LinkText | Post, Site | ✓ | 1.1 | – | – (quick fix) |
| 2.4.4 Link Purpose (In Context) | A | Menu item with generic text, a web address, or the same text for different pages | NavigationLinkText | Post, Site | – | 1.6 | – | suggests a name |
| 2.4.4 Link Purpose (In Context) | A | Link to a place on the page that does not exist; another heading is chosen from a searchable list | BrokenAnchor | Post | ✓ | 1.8 | – | – |
| 2.4.4 Link Purpose (In Context) | A | Two places with the same anchor name (links only reach the first) | DuplicateAnchor | Post | – | 1.8.2 | – | – |
| 2.4.4 Link Purpose (In Context) | A | The same "read more" link text on every excerpt in a list of posts; replaced by a Read More block | MoreLink | Post, Site | – | 1.8.2 | – | – |
| 2.4.6 Headings and Labels | AA | Vague or generic heading ("More information", "Details") | HeadingContent | Post, Site | ✓ | 1.1 | 1.5: shows how the section starts | rewrite suggestion |
| 2.5.8 Target Size (Minimum) | AA | Social icons smaller than 24 px and close to each other | SmallTargets | Post, Site | – | 1.8 | – | – |
| 3.1.1 Language of Page | A | Site language differs from the content language; a single post in another language can be marked as a whole | PageLanguage | Post | – | 1.1 | 1.5: marks the post's content with its language | – |
| 3.1.2 Language of Parts | AA | Foreign-language passage without language markup | LanguageOfParts | Post, Site | ✓ | 1.1 | – | finds the passages |
| 3.1.4 Abbreviations | AAA | Abbreviation in capitals not explained at its first use (well-known ones such as PDF or EU, names in the site or page title, and words in capitals for emphasis are skipped) | Abbreviations | Post, Site | ✓ | 1.4 | 1.8.2: accordion and tab titles, fewer false alarms | full form |
| 3.1.5 Reading Level | AAA | Paragraph that is hard to read (long sentences; reading-ease score for English and German; English, Hungarian and German text); shows the longest sentence and where it could be split | ReadingLevel | Post, Site | ✓ | 1.4 | 1.5: German; split points without AI | clearer version (every number, name and date kept) |
| 3.2.2 On Input | A | Link opening a new tab without telling the user | LinkText | Post, Site | ✓ | 1.1 | – | – (quick fix, note in the content language) |
| 4.1.2 Name, Role, Value | A | Accordion section, tab or Details block without a title | UnnamedToggle | Post, Site | – | 1.8 | 1.8.2: Details blocks | – |
| 4.1.2 Name, Role, Value | A | Link or button without a real destination (`#`, no `href`) | LinkDestination | Post, Site | ✓ | 1.3 | – | – |
| 4.1.2 Name, Role, Value | A | Embedded content (`iframe` in a Custom HTML or Classic block) without a title; `core/embed` is handled by WordPress | EmbedTitle | Post, Site | ✓ only | 1.3 | – | – |
| 4.1.2 Name, Role, Value | A | Search button whose text was deleted | SearchLabel | Post, Site | – | 1.6 | – | – |
| 4.1.2 Name, Role, Value | A | Social icon without a meaningful name | SocialLinkLabel | Post, Site | – | 1.6 | – | suggests a name |
| – | – | Linked PDF from the Media Library: its content can be placed on the page | PdfContent | Post | – | 1.8 | 1.8.2: Classic blocks | AI only: reads the PDF |
| – | – | Block of a plugin that is not active: its content cannot be checked; it can be kept as Custom HTML | MissingBlock | Post, Site | – | 1.8.2 | – | – |

## Out of scope

BEARS checks blocks in the block editor and the site editor, including Custom HTML and Classic blocks, synced patterns and footnotes. Not checked: forms, scripts and SVG drawings in Custom HTML blocks, style rules other than text color and size, markup added by the theme's PHP files or by plugins (for example forms), and the viewport setting.

Ideas for new checks are welcome on [GitHub](https://github.com/bears-accessibility/bears-accessibility/issues).

# BEARS rule catalog

The checks of BEARS, organized by WCAG 2.2 success criterion. Each check runs in the block editor, explains the problem in plain language and offers a fix that the editor approves. AI (optional, WordPress 7.0+) only adds suggestions; every check also works without it unless noted.

Status as of **BEARS 1.6.0**. The version history is in the changelog (`readme.txt`).

- **Since:** the BEARS version in which the check first appeared (1.0 = rule-based base version, 1.1 = first version with the optional AI layer, 1.3 = rule-based checks from the WCAG checklist).
- **Last extended:** the latest version that changed the check or its fix.
- **Role of AI:** what the optional AI adds; "–" means the check and its fix are fully rule-based.

## Implemented checks

| WCAG | Level | What BEARS checks | BEARS rule | Since | Last extended | Role of AI |
|---|---|---|---|---|---|---|
| 1.1.1 Non-text Content | A | Image without text alternative; decorative images marked as such | ImgAlt | 1.0 | 1.5: explains when an image is decorative; length shown as a sentence | role classification + text alternative |
| 1.1.1 Non-text Content | A | Linked image (functional) without text alternative | ImgAlt | 1.1 | – | describes the destination / action |
| 1.1.1 Non-text Content | A | Text alternative that is a file name, a generic word ("image", "photo") or repeats the caption | ImgAltQuality | 1.1 | 1.2: generic words in several languages, rule-based | new suggestion |
| 1.1.1 Non-text Content | A | Text alternative too long (over 125 characters) in Image, Cover and Media & Text blocks | ImgAltLength | 1.0 | 1.2: Cover and Media & Text | shortens |
| 1.2.1 Audio-only and Video-only (Prerecorded) | A | Audio block or audio embed (Spotify, SoundCloud…) without a transcript nearby, or with an empty Transcript section; adds the transcript written in the card, a transcript file or a link | AudioTranscript | 1.4 | – | draft transcript from the recording (audio-capable model) |
| 1.2.2 Captions (Prerecorded) | A | Video block without a captions track (muted videos are skipped) | VideoCaptions | 1.3 | – | – |
| 1.3.1 Info and Relationships | A | Heading levels skipped; content not starting at H2 | HeadingSequence, HeadingStartAtH2 | 1.0 | 1.5: explains the change and names the previous heading | – |
| 1.3.1 Info and Relationships | A | Empty heading | HeadingContent | 1.1 | – | – |
| 1.3.1 Info and Relationships | A | Paragraph that looks like a heading | PossibleHeading | 1.1 | 1.5: levels described in words (new main section, part of the previous one) | confirms and suggests the level |
| 1.3.1 Info and Relationships | A | Very long heading | HeadingLength | 1.0 | – | – |
| 1.3.1 Info and Relationships | A | Table without header cells (four repair options, incl. layout table) | TableHeader | 1.0 | 1.1: four repair options | decides header row / column / layout table |
| 1.3.1 Info and Relationships | A | Table without caption | TableCaption | 1.0 | – | caption suggestion |
| 1.3.1 Info and Relationships | A | Paragraph that looks like a list (lines starting with "–", "•" or "1.", or a run of short paragraphs); converted to a List block | PossibleList | 1.3 | – | – |
| 1.3.1 Info and Relationships | A | Underlined text that is not a link; replaced by bold, italic or no emphasis | UnderlinedText | 1.3 | 1.5: bold or italic instead | – |
| 1.3.1 Info and Relationships | – | Empty paragraphs used as spacing (replaced by a Spacer block or removed) | EmptyParagraph | 1.3 | – | – |
| 1.3.1 Info and Relationships | A | Empty table header cell (an empty corner above row headers is allowed) | EmptyHeaderCell | 1.4 | – | header text from the column values |
| 1.3.1 Info and Relationships | A | Long text (350+ words, 5+ paragraphs or list items) without headings; collapsible sections (e.g. a Transcript) do not count | SectionHeadings | 1.4 | – | where headings belong and what they say |
| 1.3.3 Sensory Characteristics | A | Instruction that points at something only by color, shape or position ("click the green button", "the box on the right"); word lists in English, Hungarian and German | SensoryInstructions | 1.4 | 1.5: German | name of the thing from the context (BEARS adds it before the noun; the color or position stays) |
| 1.4.2 Audio Control | A | Audio or video block that plays sound by itself | MediaAutoplay | 1.3 | – | – |
| 1.4.3 Contrast (Minimum) | AA | Contrast for normal text (at least 4.5:1) and for large-scale text (18 pt, or 14 pt bold; at least 3:1) | NormalTextContrast, LargeTextContrast | 1.0 | 1.2: compliant theme colors, closest compliant color, live ratio | – |
| 1.4.4 Resize Text | AA | Font size too small | SmallFontSize | 1.0 | 1.2: theme font sizes as buttons, from 16 px | – |
| 1.4.5 Images of Text | AA | Image that contains text (poster, timetable): the text can be put on the page as real text, a table or a list | ImgAlt (image of text) | 1.1 | 1.2: numbers highlighted for checking | recognizes the text and its structure |
| 1.4.5 Images of Text | AA | Without AI: an image whose file name, alt text or caption suggests text (poster, flyer, timetable, programme) is asked about; the text typed by the editor goes below the image | ImgTextSuspect | 1.5 | – | – (with AI, ImgAlt recognizes the text) |
| 1.4.8 Visual Presentation | AAA | Justified text (block alignment or inline style) | JustifiedText | 1.3 | – | – |
| 1.4.11 Non-text Contrast | AA | Button background or border against the page background (3:1) | ButtonContrast | 1.3 | – | – |
| 2.2.2 Pause, Stop, Hide | A | Animated GIF that runs longer than 5 seconds (frames and loops are measured); autoplaying video without controls | MovingMedia | 1.3 | 1.5: GIF replaced by a still image of its first frame with one click | – |
| 2.4.2 Page Titled | A | Empty or generic post / page title ("Untitled", "Hello world!", "Új bejegyzés"…) | PageTitle | 1.4 | – | title suggestion |
| 2.4.4 Link Purpose (In Context) | A | Generic link text ("click here", "more"), URL as link text, empty link or button | LinkText | 1.1 | 1.2: sentence rewrite keeps inline formatting; another model after repeated unusable rewrites | verdict + new link text or sentence |
| 2.4.4 / 2.4.9 Link Purpose | A / AAA | Same link text leading to different places | LinkText | 1.1 | 1.5: position in the group and the other destinations | suggestion |
| 2.4.4 Link Purpose (In Context) | A | Link to a file (PDF, Office) without the file type | LinkText | 1.1 | – | – (quick fix) |
| 2.4.6 Headings and Labels | AA | Vague or generic heading ("More information", "Details") | HeadingContent | 1.1 | 1.5: shows how the section starts | rewrite suggestion |
| 3.1.1 Language of Page | A | Site language differs from the content language; a single post in another language can be marked as a whole | PageLanguage | 1.1 | 1.5: marks the post's content with its language | – |
| 3.1.2 Language of Parts | AA | Foreign-language passage without language markup | LanguageOfParts | 1.1 | – | finds the passages |
| 3.1.4 Abbreviations | AAA | Abbreviation in capitals not explained at its first use (well-known ones such as PDF or EU, and names in the site or page title, are skipped) | Abbreviations | 1.4 | – | full form |
| 3.1.5 Reading Level | AAA | Paragraph that is hard to read (long sentences; reading-ease score for English and German; English, Hungarian and German text); shows the longest sentence and where it could be split | ReadingLevel | 1.4 | 1.5: German; split points without AI | clearer version (every number, name and date kept) |
| 3.2.2 On Input | A | Link opening a new tab without telling the user | LinkText | 1.1 | – | – (quick fix, note in the content language) |
| 4.1.2 Name, Role, Value | A | Link or button without a real destination (`#`, no `href`) | LinkDestination | 1.3 | – | – |
| 4.1.2 Name, Role, Value | A | Embedded content (`iframe` in a Custom HTML or Classic block) without a title; `core/embed` is handled by WordPress | EmbedTitle | 1.3 | – | – |

## Site editor checks

| WCAG | Level | What BEARS checks | BEARS rule | Since | Where it runs |
|---|---|---|---|---|---|
| 1.1.1 Non-text Content | A | Site logo whose text is generic or a file name, or missing with no site title | SiteLogoAlt | 1.6 | wherever the block is |
| 1.3.1 Info and Relationships | A | Header / footer template part rendered as another HTML element | TemplatePartArea | 1.6 | site editor |
| 2.4.1 Bypass Blocks | A | Template with no main content area, or more than one | MainLandmark | 1.6 | templates |
| 2.4.1 Bypass Blocks | A | Several menus without names of their own | NavigationName | 1.6 | wherever the block is |
| 2.4.4 Link Purpose (In Context) | A | Menu item with generic text, a web address, or the same text for different pages | NavigationLinkText | 1.6 | wherever the block is |
| 4.1.2 Name, Role, Value | A | Search button whose text was deleted | SearchLabel | 1.6 | wherever the block is |
| 4.1.2 Name, Role, Value | A | Social icon without a meaningful name | SocialLinkLabel | 1.6 | wherever the block is |

## Where the checks run

All checks run both on posts and pages and in the site editor, with these exceptions. Only on posts and pages: PageTitle, PageLanguage and HeadingStartAtH2. Only in the site editor: MainLandmark, TemplatePartArea.

## Planned

The checks planned in 1.3 were added in 1.4. Ideas for new checks are welcome on GitHub.

## Out of scope

BEARS checks blocks in the block editor and the site editor. Not checked: hand-written HTML in Custom HTML blocks (apart from untitled frames), markup added by the theme's PHP files or by plugins (for example forms), and the viewport setting.

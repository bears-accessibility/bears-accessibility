# Rule catalogue – BEARS ↔ Equalize Digital Accessibility Checker

The PHP files of Equalize Digital Accessibility Checker (`Rules/`) contain **metadata only**: title, summary, why it matters, how to fix, WCAG criterion, severity, affected disabilities. Detection lives in the plugin's JS bundle (`'ruleset' => 'js'`, partly axe-core), so there is no logic to port. What is worth reusing: the rule list as a checklist, the WCAG mapping and the slugs (for comparative evaluation). Both plugins are GPLv2+; texts may be reused with attribution, but BEARS keeps its own wording and translations.

Status as of **BEARS 1.2.0**. The table shows the current state; the version history is in the changelog (`readme.txt`).

- **Since:** the BEARS version in which the check first appeared. 1.0 = rule-based base version, 1.1 = first version with the optional AI layer.
- **Last extended:** the latest version that changed the check or its fix.
- **Role of AI:** what the optional AI adds; "–" means the check and its fix are fully rule-based.

## Checks in the block editor

| ED slug | WCAG | BEARS rule | Since | Last extended | Role of AI |
|---|---|---|---|---|---|
| img_alt_missing | 1.1.1 | ImgAlt | 1.0 | 1.2: asks the editor when decorative vs informative is uncertain; number check for images of text | role classification + alt text (single request) |
| img_alt_empty | 1.1.1 | ImgAlt (explicit decorative flag) | 1.0 | 1.2: legacy BEARS flag moved to core `isDecorative` | decorative / redundant decision |
| img_linked_alt_missing / _empty | 1.1.1 | ImgAlt (linked image = functional) | 1.1 | – | describe destination / action |
| img_alt_invalid | 1.1.1 | ImgAltQuality (file name, generic word) | 1.1 | 1.2: generic words in several languages, rule-based | regenerate |
| img_alt_redundant | 1.1.1 | ImgAltQuality (alt = caption) | 1.1 | – | regenerate |
| img_alt_long | 1.1.1 | ImgAltLength | 1.0 | 1.2: also Cover and Media & Text blocks | shorten |
| link_ambiguous_text | 2.4.4 | LinkText (generic) | 1.1 | 1.2: sentence rewrite keeps inline formatting; another model after repeated bad rewrites | batch verdict + suggestion |
| link_text_is_url | 2.4.4 | LinkText (url) | 1.1 | – | suggestion |
| empty_link | 2.4.4 | LinkText (empty) | 1.1 | – | suggestion |
| link_pdf / link_ms_office_file / link_non_html_file | – | LinkText (file) | 1.1 | – | – (quick fix: "(PDF)") |
| link_blank | 3.2.2 | LinkText (new_tab) | 1.1 | – | – (quick fix) |
| empty_button | 4.1.2 | LinkText (core/button, empty) | 1.1 | – | suggestion |
| empty_heading_tag | 1.3.1 | HeadingContent | 1.1 | – | – |
| incorrect_heading_order | 1.3.1 | HeadingSequence, HeadingStartAtH2 | 1.0 | – | – |
| possible_heading | 1.3.1 | PossibleHeading | 1.1 | – | confirmation + level |
| missing_table_header | 1.3.1 | TableHeader | 1.0 | 1.1: four repair options | is the first row a header / layout table |
| color_contrast_failure | 1.4.3 | SmallTextContrast, LargeTextContrast | 1.0 | 1.2: compliant theme colours, closest compliant colour, live ratio | – |
| text_small | 1.4.4 | SmallFontSize | 1.0 | 1.2: theme font sizes as buttons, from 16 px | – |
| missing_lang_attr | 3.1.1 | PageLanguage (mismatch warning) | 1.1 | – | – (partial) |

## BEARS-only checks (not in ED)

| BEARS rule | WCAG | Since | Last extended | Role of AI |
|---|---|---|---|---|
| HeadingLength | 1.3.1 | 1.0 | – | – |
| TableCaption | 1.3.1 | 1.0 | – | caption suggestion |
| HeadingContent (vague / generic headings) | 2.4.6 | 1.1 | 1.2: vague headings recognised rule-based in several languages, also without AI | rewrite suggestion |
| LanguageOfParts | 3.1.2 | 1.1 | – | finds foreign-language passages |

## Proposed next steps

| ED slug | WCAG | Idea | Role of AI |
|---|---|---|---|
| img_animated_gif | 2.2.2 | detect `.gif` + frame count on the server | – |
| link_improper | 4.1.2 | link without `href` / `#` | – |
| missing_headings | 1.3.1 | long text without headings | structure suggestion |
| empty_table_header | 1.3.1 | empty header cell | header text suggestion |
| text_justified | 1.4.8 | remove justified alignment | – |
| underlined_text | 1.3.1 | remove `<u>` | – |
| empty_paragraph_tag | – | low priority | – |
| missing_transcript / video_present | 1.2.1 | transcript for audio/video | transcript draft (later) |
| iframe_missing_title | 4.1.2 | WordPress adds titles to core/embed; core/html later | – |

## Outside the block editor (not planned)

These only occur in `core/html` blocks, in the theme / template or in form plugins:
aria_hidden, broken_aria_reference, tab_order_modified, image_map_missing_alt_text (core/html); meta_viewport, missing_title, broken_skip_anchor_link (theme / template); duplicate_form_label, missing_form_label (form plugins); slider_present, text_blinking_scrolling, long_description_invalid.

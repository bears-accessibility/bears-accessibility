# Rule catalogue – BEARS ↔ Equalize Digital Accessibility Checker

The PHP files of Equalize Digital Accessibility Checker (`Rules/`) contain **metadata only**: title, summary, why it matters, how to fix, WCAG criterion, severity, affected disabilities. Detection lives in the plugin's JS bundle (`'ruleset' => 'js'`, partly axe-core), so there is no logic to port. What is worth reusing: the rule list as a checklist, the WCAG mapping and the slugs (for comparative evaluation). Both plugins are GPLv2+; texts may be reused with attribution, but BEARS keeps its own wording and translations.

Legend: ✅ existed · 🆕 new in 1.1 · ➕ proposed next step · ⛔ outside the block editor (theme / template / custom HTML)

| ED slug | WCAG | BEARS | Status | Role of AI |
|---|---|---|---|---|
| img_alt_missing | 1.1.1 | ImgAlt | ✅ + AI | role classification + alt (single request) |
| img_alt_empty | 1.1.1 | ImgAlt (explicit decorative flag) | ✅ extended | decorative / redundant decision |
| img_linked_alt_missing / _empty | 1.1.1 | ImgAlt (linked image = functional) | 🆕 | describe destination / action |
| img_alt_invalid | 1.1.1 | ImgAltQuality (file name, generic word) | 🆕 | regenerate |
| img_alt_redundant | 1.1.1 | ImgAltQuality (alt = caption) | 🆕 | regenerate |
| img_alt_long | 1.1.1 | ImgAltLength | ✅ + AI | shorten |
| img_animated_gif | 2.2.2 | – | ➕ | – (deterministic: `.gif` + frame count on the server) |
| link_ambiguous_text | 2.4.4 | LinkText (generic) | 🆕 | batch verdict + suggestion |
| link_text_is_url | 2.4.4 | LinkText (url) | 🆕 | suggestion |
| empty_link | 2.4.4 | LinkText (empty) | 🆕 | suggestion |
| link_pdf / link_ms_office_file / link_non_html_file | – | LinkText (file) | 🆕 | – (quick fix: "(PDF)") |
| link_blank | 3.2.2 | LinkText (new_tab) | 🆕 | – (quick fix) |
| link_improper | 4.1.2 | – | ➕ | – (link without `href` / `#`) |
| empty_button | 4.1.2 | LinkText (core/button, empty) | 🆕 | suggestion |
| empty_heading_tag | 1.3.1 | HeadingContent | 🆕 | – |
| incorrect_heading_order | 1.3.1 | HeadingSequence, HeadingStartAtH2 | ✅ | – |
| possible_heading | 1.3.1 | PossibleHeading | 🆕 | confirmation + level |
| missing_headings | 1.3.1 | – | ➕ | structure suggestion for long texts |
| missing_table_header | 1.3.1 | TableHeader | ✅ + AI | is the first row a header / layout table |
| empty_table_header | 1.3.1 | – | ➕ | header cell text suggestion |
| color_contrast_failure | 1.4.3 | Small/LargeTextContrast | ✅ + colour suggestion | – (deterministic, no AI needed) |
| text_small | 1.4.4 | SmallFontSize | ✅ | – |
| text_justified | 1.4.8 | – | ➕ | – (remove justified alignment) |
| underlined_text | 1.3.1 | – | ➕ | – (remove `<u>`) |
| empty_paragraph_tag | – | – | ➕ (low) | – |
| missing_transcript / video_present | 1.2.1 | – | ➕ | transcript draft from audio/video (later) |
| missing_lang_attr | 3.1.1 | PageLanguage (mismatch warning) | 🆕 partial | – |
| iframe_missing_title | 4.1.2 | – | ⛔/➕ | WP adds titles to core/embed; core/html later |
| aria_hidden, broken_aria_reference, tab_order_modified, image_map_missing_alt_text | – | – | ⛔ | only occur in `core/html` blocks |
| meta_viewport, missing_title, broken_skip_anchor_link | – | – | ⛔ | theme / template |
| duplicate_form_label, missing_form_label | – | – | ⛔ | form plugins |
| slider_present, text_blinking_scrolling, long_description_invalid | – | – | ⛔ | – |

**BEARS-only (not in ED):** LanguageOfParts (WCAG 3.1.2), content part of HeadingContent (2.4.6), HeadingLength, TableCaption, colour suggestion.

/**
 * Rule registry. One rule = one file in src/js/rules/.
 * Every rule receives (block, iframeBody, ctx) and returns one problem, a list
 * of problems or null.
 *
 * The rules and their WCAG success criteria are listed in docs/rule-catalog.md.
 */

// Images – WCAG 1.1.1
export { default as ImgAlt, ImgAltQuality, ImgTextSuspect } from "./ImgAlt"; // R1 + AI; images of text without AI (1.4.1)
export { default as ImgAltLength } from "./ImgAltLength"; // + AI shorten
export { default as InlineImage } from "./InlineImage"; // pictures inside a text

// Links – WCAG 2.4.4 / 2.4.9
export { default as LinkText } from "./LinkText"; // R2 + AI batch

// Headings – WCAG 1.3.1 / 2.4.6
export { default as HeadingLength } from "./HeadingLength";
export { default as HeadingStartAtH2 } from "./HeadingStartAtH2";
export { default as HeadingSequence } from "./HeadingSequence";
export { default as HeadingContent, PossibleHeading } from "./HeadingContent"; // R3 + AI batch

// Language – WCAG 3.1.1 / 3.1.2
export { default as LanguageOfParts, PageLanguage } from "./LanguageOfParts"; // R4 + AI batch

// Tables – WCAG 1.3.1
export { default as TableHeader } from "./TableHeader"; // R5 + AI batch verdict
export { default as TableCaption } from "./TableCaption"; // + AI caption

// Text – WCAG 1.4.3 / 1.4.4
export { default as NormalTextContrast } from "./NormalTextContrast";
export { default as LargeTextContrast } from "./LargeTextContrast";
export { default as SmallFontSize } from "./SmallFontSize";
export { InlineContrast, InlineFontSize } from "./InlineText"; // single words and phrases

// Text structure and formatting – WCAG 1.3.1 / 1.4.8 (1.3)
export { PossibleList, UnderlinedText, EmptyParagraph, JustifiedText } from "./TextStructure";

// Buttons – WCAG 1.4.11 (1.3)
export { default as ButtonContrast } from "./ButtonContrast";

// Links, buttons and embeds that go nowhere / have no name – WCAG 4.1.2 (1.3)
export { LinkDestination, EmbedTitle } from "./NameRoleValue";

// Media – WCAG 1.2.2 / 1.4.2 / 2.2.2 (1.3)
export { MediaAutoplay, MovingMedia, VideoCaptions } from "./Media";

// "Read more" of post excerpts – WCAG 2.4.4 (1.8.2)
export { default as MoreLink } from "./MoreLink";

// A block whose plugin is not active (1.8.2)
export { default as MissingBlock } from "./MissingBlock";

// The featured image – WCAG 1.1.1 (1.8.2)
export { default as FeaturedImage } from "./FeaturedImage";

// Classic block shortcodes – WCAG 1.1.1 / 1.4.2 (1.8.2)
export { ClassicAutoplay, ClassicGallery } from "./Classic";

// 1.4 – rule-based checks with optional AI suggestions
export { default as EmptyHeaderCell } from "./TableHeaderCell"; // WCAG 1.3.1
export { default as PageTitle } from "./PageTitle"; // WCAG 2.4.2
export { default as SectionHeadings } from "./SectionHeadings"; // WCAG 1.3.1 / 2.4.10
export { default as Abbreviations } from "./Abbreviations"; // WCAG 3.1.4 (AAA)
export { default as SensoryInstructions } from "./SensoryInstructions"; // WCAG 1.3.3
export { default as AudioTranscript } from "./AudioTranscript"; // WCAG 1.2.1
export { default as ReadingLevel } from "./ReadingLevel"; // WCAG 3.1.5 (AAA)

// 1.6 – site editor blocks. MainLandmark and TemplatePartArea run in templates
// only; the others wherever their block appears.
export { default as NavigationLinkText } from "./NavigationLinkText"; // WCAG 2.4.4
export { default as NavigationName } from "./NavigationName"; // WCAG 1.3.1 / 2.4.1
export { default as SiteLogoAlt } from "./SiteLogoAlt"; // WCAG 1.1.1
export { default as SearchLabel } from "./SearchLabel"; // WCAG 4.1.2
export { default as SocialLinkLabel } from "./SocialLinkLabel"; // WCAG 4.1.2
export { default as MainLandmark } from "./MainLandmark"; // WCAG 2.4.1
export { default as TemplatePartArea } from "./TemplatePartArea"; // WCAG 1.3.1

// 1.8
export { default as ImgAltMismatch } from "./ImgAltMismatch"; // WCAG 1.1.1 (AI check)
export { default as PdfContent } from "./PdfContent"; // AI
export { default as UnicodeLetters } from "./UnicodeLetters"; // WCAG 1.3.1
export { default as BrokenAnchor } from "./BrokenAnchor"; // WCAG 2.4.4
export { DuplicateAnchor } from "./BrokenAnchor";
export { default as ColorOnly } from "./ColorOnly"; // WCAG 1.4.1
export { default as UnnamedToggle } from "./UnnamedToggle"; // WCAG 4.1.2
export { default as ImageTextContrast } from "./ImageTextContrast"; // WCAG 1.4.3
export { default as SmallTargets } from "./SmallTargets"; // WCAG 2.5.8
export { default as VideoDescription } from "./VideoDescription"; // WCAG 1.2.5

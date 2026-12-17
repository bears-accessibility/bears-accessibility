/**
 * Rule registry. One rule = one file in src/js/rules/.
 * Rules with `usesContext = true` receive (block, iframeBody, ctx) and may
 * return several problems; legacy rules keep their original signature.
 *
 * The rules and their WCAG success criteria are listed in docs/rule-catalog.md.
 */

// Images – WCAG 1.1.1
export { default as ImgAlt, ImgAltQuality } from "./ImgAlt"; // R1 + AI
export { default as ImgAltLength } from "./ImgAltLength"; // + AI shorten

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

// Text structure and formatting – WCAG 1.3.1 / 1.4.8 (1.3)
export { PossibleList, UnderlinedText, EmptyParagraph, JustifiedText } from "./TextStructure";

// Buttons – WCAG 1.4.11 (1.3)
export { default as ButtonContrast } from "./ButtonContrast";

// Links, buttons and embeds that go nowhere / have no name – WCAG 4.1.2 (1.3)
export { LinkDestination, EmbedTitle } from "./NameRoleValue";

// Media – WCAG 1.2.2 / 1.4.2 / 2.2.2 (1.3)
export { MediaAutoplay, MovingMedia, VideoCaptions } from "./Media";

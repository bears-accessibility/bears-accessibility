/**
 * Presentation metadata per rule: category, WCAG reference and the default
 * plain-language title ("what is wrong") and impact ("who is affected").
 * A rule may override title / impact per problem (e.g. LinkText variants).
 */
import { __ } from "@wordpress/i18n";

export const CATEGORIES = {
  images: __("Images", "bears-accessibility"),
  links: __("Links", "bears-accessibility"),
  buttons: __("Buttons", "bears-accessibility"),
  headings: __("Headings", "bears-accessibility"),
  language: __("Language", "bears-accessibility"),
  tables: __("Tables", "bears-accessibility"),
  text: __("Text", "bears-accessibility"),
  media: __("Media", "bears-accessibility"),
  structure: __("Page structure", "bears-accessibility"),
};

const IMPACT_IMAGE = __("Screen reader users won't know what the image shows.", "bears-accessibility");
const IMPACT_HEADINGS = __("Screen reader users move around the page by its headings.", "bears-accessibility");
const IMPACT_CONTRAST = __("People with low vision may not be able to read it.", "bears-accessibility");

export const RULE_META = {
  ImgAlt: {
    category: "images",
    wcag: "1.1.1",
    level: "A",
    title: __("This image has no text alternative", "bears-accessibility"),
    impact: IMPACT_IMAGE,
  },
  ImgAltQuality: { category: "images", wcag: "1.1.1", level: "A", impact: IMPACT_IMAGE },
  ImgTextSuspect: {
    category: "images",
    wcag: "1.4.5",
    level: "AA",
    title: __("This image may contain text", "bears-accessibility"),
    impact: __("Screen reader users can't read text that is only in an image.", "bears-accessibility"),
  },
  ImgAltLength: {
    category: "images",
    wcag: "1.1.1",
    level: "A",
    title: __("The text alternative is very long", "bears-accessibility"),
    impact: __("Screen readers read it out in full, which slows users down.", "bears-accessibility"),
  },
  LinkText: {
    category: "links",
    wcag: "2.4.4",
    level: "A",
    impact: __("Screen reader users often hear only the link text, without the sentence around it.", "bears-accessibility"),
  },
  HeadingLength: {
    category: "headings",
    title: __("This heading is very long", "bears-accessibility"),
    impact: __("Long headings are hard to scan when moving around by headings.", "bears-accessibility"),
  },
  HeadingStartAtH2: {
    category: "headings",
    wcag: "1.3.1",
    level: "A",
    title: __("The page title is already the main (H1) heading", "bears-accessibility"),
    impact: __("A second H1 makes the page structure unclear.", "bears-accessibility"),
  },
  HeadingSequence: {
    category: "headings",
    wcag: "1.3.1",
    level: "A",
    title: __("A heading level is skipped", "bears-accessibility"),
    impact: IMPACT_HEADINGS,
  },
  HeadingContent: { category: "headings", wcag: "2.4.6", level: "AA", impact: IMPACT_HEADINGS },
  PossibleHeading: {
    category: "headings",
    wcag: "1.3.1",
    level: "A",
    impact: __("It looks like a heading, but screen reader users can't jump to it.", "bears-accessibility"),
  },
  LanguageOfParts: {
    category: "language",
    wcag: "3.1.2",
    level: "AA",
    impact: __("Screen readers would read it with the wrong pronunciation.", "bears-accessibility"),
  },
  PageLanguage: {
    category: "language",
    wcag: "3.1.1",
    level: "A",
    impact: __("Screen readers may pronounce this content incorrectly.", "bears-accessibility"),
  },
  TableHeader: {
    category: "tables",
    wcag: "1.3.1",
    level: "A",
    title: __("This table has no headers", "bears-accessibility"),
    impact: __("Screen reader users can't tell which column or row a value belongs to.", "bears-accessibility"),
  },
  TableCaption: {
    category: "tables",
    title: __("This table has no caption", "bears-accessibility"),
    impact: __("A caption tells users what the table is about before they read it.", "bears-accessibility"),
  },
  NormalTextContrast: {
    category: "text",
    wcag: "1.4.3",
    level: "AA",
    title: __("This text is hard to read", "bears-accessibility"),
    impact: IMPACT_CONTRAST,
  },
  LargeTextContrast: {
    category: "text",
    wcag: "1.4.3",
    level: "AA",
    title: __("This large text is hard to read", "bears-accessibility"),
    impact: IMPACT_CONTRAST,
  },
  InlineContrast: {
    category: "text",
    wcag: "1.4.3",
    level: "AA",
    title: __("Part of this text is hard to read", "bears-accessibility"),
    impact: IMPACT_CONTRAST,
  },
  InlineFontSize: {
    category: "text",
    title: __("Part of this text is very small", "bears-accessibility"),
    impact: __("Small text is hard to read, especially on phones.", "bears-accessibility"),
  },
  PossibleList: {
    category: "text",
    wcag: "1.3.1",
    level: "A",
    title: __("This looks like a list", "bears-accessibility"),
    impact: __("Screen reader users won't know it is a list or how many items it has.", "bears-accessibility"),
  },
  UnderlinedText: {
    category: "text",
    wcag: "1.3.1",
    level: "A",
    title: __("This underlined text is not a link", "bears-accessibility"),
    impact: __("Visitors may think it is a link and try to click it.", "bears-accessibility"),
  },
  EmptyParagraph: {
    category: "text",
    title: __("Empty paragraphs are used as spacing", "bears-accessibility"),
    impact: __("Screen readers announce each empty line as \"blank\".", "bears-accessibility"),
  },
  JustifiedText: {
    category: "text",
    wcag: "1.4.8",
    level: "AAA",
    title: __("This text is justified", "bears-accessibility"),
    impact: __("Uneven gaps between words make reading harder, especially with dyslexia.", "bears-accessibility"),
  },
  ButtonContrast: {
    category: "buttons",
    wcag: "1.4.11",
    level: "AA",
    title: __("This button is hard to see", "bears-accessibility"),
    impact: __("People with low vision may not notice the button.", "bears-accessibility"),
  },
  LinkDestination: {
    category: "links",
    wcag: "4.1.2",
    level: "A",
    impact: __("Keyboard and screen reader users cannot use a link without an address.", "bears-accessibility"),
  },
  EmbedTitle: {
    category: "media",
    wcag: "4.1.2",
    level: "A",
    title: __("This embedded content has no title", "bears-accessibility"),
    impact: __("Screen reader users hear only \"frame\" and don't know what it is.", "bears-accessibility"),
  },
  MediaAutoplay: {
    category: "media",
    wcag: "1.4.2",
    level: "A",
    title: __("This media plays sound by itself", "bears-accessibility"),
    impact: __("The sound drowns out the screen reader.", "bears-accessibility"),
  },
  MovingMedia: {
    category: "media",
    wcag: "2.2.2",
    level: "A",
    title: __("This moving content cannot be paused", "bears-accessibility"),
    impact: __("Movement that cannot be stopped distracts and can make people unwell.", "bears-accessibility"),
  },
  VideoCaptions: {
    category: "media",
    wcag: "1.2.2",
    level: "A",
    title: __("This video has no captions", "bears-accessibility"),
    impact: __("Deaf and hard of hearing visitors can't follow what is said.", "bears-accessibility"),
  },
  EmptyHeaderCell: {
    category: "tables",
    wcag: "1.3.1",
    level: "A",
    title: __("The table has empty header cells", "bears-accessibility"),
    impact: __("Screen readers read the values without saying what they are.", "bears-accessibility"),
  },
  PageTitle: {
    category: "headings",
    wcag: "2.4.2",
    level: "A",
    title: __("The page title needs attention", "bears-accessibility"),
    impact: __("Visitors and screen readers use the title to know where they are.", "bears-accessibility"),
  },
  SectionHeadings: {
    category: "headings",
    wcag: "1.3.1",
    level: "A",
    title: __("Long text without headings", "bears-accessibility"),
    impact: IMPACT_HEADINGS,
  },
  Abbreviations: {
    category: "text",
    wcag: "3.1.4",
    level: "AAA",
    title: __("An abbreviation is not explained", "bears-accessibility"),
    impact: __("Readers who don't know it can't understand the text.", "bears-accessibility"),
  },
  SensoryInstructions: {
    category: "text",
    wcag: "1.3.3",
    level: "A",
    title: __("The instruction relies on color or position", "bears-accessibility"),
    impact: __("Blind and color-blind visitors can't find what is meant.", "bears-accessibility"),
  },
  AudioTranscript: {
    category: "media",
    wcag: "1.2.1",
    level: "A",
    title: __("This audio has no transcript", "bears-accessibility"),
    impact: __("Deaf and hard of hearing visitors can't follow it.", "bears-accessibility"),
  },
  ReadingLevel: {
    category: "text",
    wcag: "3.1.5",
    level: "AAA",
    title: __("This text may be hard to understand", "bears-accessibility"),
    impact: __("Many readers struggle with long sentences and difficult words.", "bears-accessibility"),
  },
  NavigationLinkText: {
    category: "links",
    wcag: "2.4.4",
    level: "A",
    impact: __("Screen reader users often hear only the menu item text.", "bears-accessibility"),
    title: __("A menu item does not say where it goes", "bears-accessibility"),
  },
  NavigationName: {
    category: "structure",
    wcag: "2.4.1",
    level: "A",
    title: __("This menu has no name", "bears-accessibility"),
    impact: __("Screen reader users can't tell the menus apart.", "bears-accessibility"),
  },
  SiteLogoAlt: {
    category: "images",
    wcag: "1.1.1",
    level: "A",
    title: __("The logo text does not name your site", "bears-accessibility"),
    impact: __("Screen reader users won't know where the logo link leads.", "bears-accessibility"),
  },
  SearchLabel: {
    category: "buttons",
    wcag: "4.1.2",
    level: "A",
    title: __("The search button has no name", "bears-accessibility"),
    impact: __("Screen reader users can't tell what the button does.", "bears-accessibility"),
  },
  SocialLinkLabel: {
    category: "links",
    wcag: "4.1.2",
    level: "A",
    title: __("A social icon does not say where it goes", "bears-accessibility"),
    impact: __("Screen reader users hear only \"link\".", "bears-accessibility"),
  },
  MainLandmark: {
    category: "structure",
    wcag: "2.4.1",
    level: "A",
    title: __("This template has no main content area", "bears-accessibility"),
    impact: __("Keyboard and screen reader users can't skip straight to the content.", "bears-accessibility"),
  },
  TemplatePartArea: {
    category: "structure",
    wcag: "1.3.1",
    level: "A",
    title: __("The header is not marked as a header", "bears-accessibility"),
    impact: __("Screen reader users can't jump to it.", "bears-accessibility"),
  },
  ImgAltMismatch: {
    category: "images",
    wcag: "1.1.1",
    level: "A",
    impact: IMPACT_IMAGE,
  },
  PdfContent: {
    category: "links",
    title: __("This PDF could be text on the page", "bears-accessibility"),
    impact: __("Some visitors cannot read the file.", "bears-accessibility"),
  },
  UnicodeLetters: {
    category: "text",
    wcag: "1.3.1",
    level: "A",
    title: __("Styled letters that not every screen reader can read", "bears-accessibility"),
    impact: __("Some screen reader users hear symbols instead of words.", "bears-accessibility"),
  },
  BrokenAnchor: {
    category: "links",
    wcag: "2.4.4",
    level: "A",
    title: __("This link goes nowhere on this page", "bears-accessibility"),
    impact: __("Visitors activate it and nothing happens.", "bears-accessibility"),
  },
  ColorOnly: {
    category: "text",
    wcag: "1.4.1",
    level: "A",
    title: __("Only color marks some words", "bears-accessibility"),
    impact: __("Color-blind and blind visitors miss the difference.", "bears-accessibility"),
  },
  UnnamedToggle: {
    category: "buttons",
    wcag: "4.1.2",
    level: "A",
    impact: __("Screen reader users can't tell what it opens.", "bears-accessibility"),
  },
  ImageTextContrast: {
    category: "text",
    wcag: "1.4.3",
    level: "AA",
    title: __("The text on this picture is hard to read", "bears-accessibility"),
    impact: IMPACT_CONTRAST,
  },
  SmallTargets: {
    category: "buttons",
    wcag: "2.5.8",
    level: "AA",
    title: __("These icons are hard to hit", "bears-accessibility"),
    impact: __("People with limited hand control may miss them.", "bears-accessibility"),
  },
  VideoDescription: {
    category: "media",
    wcag: "1.2.5",
    level: "AA",
    title: __("Does this video show something that is not said?", "bears-accessibility"),
    impact: __("Blind visitors miss what only the picture shows.", "bears-accessibility"),
  },
  SmallFontSize: {
    category: "text",
    title: __("This text is very small", "bears-accessibility"),
    impact: __("Small text is hard to read, especially on phones.", "bears-accessibility"),
  },
};

/** Problem + rule metadata merged into what the issue card shows. */
export const describeProblem = (problem) => {
  const meta = RULE_META[problem.ruleId] || {};
  return {
    category: problem.category || meta.category || "text",
    // Card titles are short and end without a full stop.
    title: String(problem.title || meta.title || problem.what || "").replace(/\.\s*$/, ""),
    impact: problem.impact || meta.impact || null,
    details: problem.why,
    wcag: problem.wcag || meta.wcag || null,
    level: problem.level || meta.level || null,
    thumbnail: problem.thumbnail || null,
  };
};

/**
 * Presentation metadata per rule: category, WCAG reference and the default
 * plain-language title ("what is wrong") and impact ("who is affected").
 * A rule may override title / impact per problem (e.g. LinkText variants).
 */
import { __ } from "@wordpress/i18n";

export const CATEGORIES = {
  images: __("Images", "bears-accessibility"),
  links: __("Links", "bears-accessibility"),
  headings: __("Headings", "bears-accessibility"),
  language: __("Language", "bears-accessibility"),
  tables: __("Tables", "bears-accessibility"),
  text: __("Text", "bears-accessibility"),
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
    impact: __("Screen readers read the whole page with the wrong pronunciation.", "bears-accessibility"),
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
  SmallTextContrast: {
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
    title: problem.title || meta.title || problem.what,
    impact: problem.impact || meta.impact || null,
    details: problem.why,
    wcag: problem.wcag || meta.wcag || null,
    level: problem.level || meta.level || null,
    thumbnail: problem.thumbnail || null,
  };
};

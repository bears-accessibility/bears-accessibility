import { __ } from "@wordpress/i18n";
import { createElement } from "@wordpress/element";
import More from "../More";

/** One sentence that explains heading levels to people who never heard of H2. */
export const headingLevelsExplained = () =>
  __(
    "Heading levels show the structure of the page, like a table of contents: H2 is a main section, H3 is part of an H2 section, H4 is part of an H3.",
    "bears-accessibility",
  );

/** The same explanation as a disclosure under a heading-level fix. */
export const HeadingLevelsMore = () =>
  createElement(More, { summary: __("What are heading levels?", "bears-accessibility") }, createElement("p", null, headingLevelsExplained()));

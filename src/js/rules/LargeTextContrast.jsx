import { __ } from "@wordpress/i18n";
import { createContrastRule } from "./textContrast";

export default createContrastRule({
  large: true,
  required: 3,
  what: __("Text larger than 18pt (or bold 14pt) should display a minimum contrast ratio of 3:1.", "bears-accessibility"),
  why: __(
    "Text is difficult to read without sufficient contrast between the text and the background, especially for those with low vision.",
    "bears-accessibility",
  ),
});

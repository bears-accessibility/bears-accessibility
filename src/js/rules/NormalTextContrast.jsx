import { __ } from "@wordpress/i18n";
import ContrastFix from "../ContrastFix";
import { isVirtualId } from "../core/htmlSource";
import { measureHtmlElement } from "../core/htmlMeasure";
import { calculateContrast, getEffectiveBackground, getParentWithBackground, getRGBAObject } from "../ColorHelper";

const FONT_WEIGHT_BOLD = 700;
const FONT_SIZE_NORMAL = 18 * (4 / 3);
const FONT_SIZE_NORMAL_WHEN_BOLD = 14 * (4 / 3);
const REQUIRED_CONTRAST = 4.5;

const NormalTextContrast = (block, iframeBody, editorSettings) => {
  let backgroundColor = null,
    fontWeight = null,
    fontSize = null,
    elementColor = null;

  const isValid = () => {
    if (isVirtualId(block.clientId)) {
      const measured = measureHtmlElement(block, iframeBody);
      if (!measured?.text) return false;
      ({ color: elementColor, background: backgroundColor, fontSize, fontWeight } = measured);
      return fails();
    }
    const element = iframeBody.querySelector(
      `[data-block="${block.clientId}"]`,
    );
    if (!element || block.name == "core/social-link") return;

    const backgroundElement = getParentWithBackground(element);
    if (!backgroundElement) return;

    const presetColors = editorSettings.colors;
    if (!presetColors) return;

    if (
      block.attributes.style?.color?.background ||
      block.attributes?.customIconBackgroundColor
    ) {
      backgroundColor =
        block.attributes?.style?.color.background ||
        block.attributes?.customIconBackgroundColor;
    } else if (
      block.attributes.backgroundColor ||
      block.attributes?.iconBackgroundColor
    ) {
      backgroundColor = presetColors.find(
        (c) =>
          c.slug == block.attributes.backgroundColor ||
          c.slug == block.attributes?.iconBackgroundColor,
      )?.color;
    } else {
      backgroundColor =
        getEffectiveBackground(backgroundElement);
    }

    if (
      block.attributes.style?.color?.text ||
      block.attributes?.customIconColor
    ) {
      elementColor =
        block.attributes?.style?.color.text ||
        block.attributes?.customIconColor;
    } else if (block.attributes.textColor || block.attributes?.iconColor) {
      elementColor = presetColors.find(
        (c) =>
          c.slug == block.attributes.textColor ||
          c.slug == block.attributes?.iconColor,
      )?.color;
    } else {
      elementColor = window.getComputedStyle(element).color;
    }

    fontSize = parseFloat(
      window.getComputedStyle(element).fontSize.replace(/px/g, ""),
    );
    fontWeight = parseInt(window.getComputedStyle(element).fontWeight);
    if (!elementColor || !backgroundColor) return;
    // A semi-transparent background (e.g. a theme's #0a0a0a08 surface) shows
    // what is under it: use the blended color the visitor actually sees.
    if (getRGBAObject(backgroundColor).opacity < 1) backgroundColor = getEffectiveBackground(backgroundElement);
    return fails();
  };

  const fails = () => {
    if (
      (fontSize <= FONT_SIZE_NORMAL && fontWeight < FONT_WEIGHT_BOLD) ||
      (fontSize <= FONT_SIZE_NORMAL_WHEN_BOLD && fontWeight >= FONT_WEIGHT_BOLD)
    )
      return calculateContrast(elementColor, backgroundColor) < REQUIRED_CONTRAST;
    return false;
  };

  if (!isValid()) {
    return null;
  }

  const what = __(
    "Text smaller than 18pt (or bold 14pt) should display a minimum contrast ratio of 4.5:1.",
    "bears-accessibility",
  );
  const why = __(
    "Text is difficult to read without sufficient contrast between the text and the background, especially for those with low vision.",
    "bears-accessibility",
  );

  return {
    what,
    why,
    fixComponent: (
      <ContrastFix
        block={block}
        iframeBody={iframeBody}
        backgroundColor={backgroundColor}
        currentColor={elementColor}
        required={REQUIRED_CONTRAST}
        palette={editorSettings.colors || []}
      />
    ),
    block,
  };
};

export default NormalTextContrast;

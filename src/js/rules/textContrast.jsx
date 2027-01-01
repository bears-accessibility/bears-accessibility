/**
 * Text contrast (WCAG 1.4.3). One logic for both rules: normal text needs
 * 4.5:1, large text (18pt, or 14pt bold, and larger) 3:1. Text that lies on
 * the picture of a Cover block is left to ImageTextContrast.
 */
import ContrastFix from "../ContrastFix";
import { isVirtualId } from "../core/htmlSource";
import { measureHtmlElement } from "../core/htmlMeasure";
import { calculateContrast, getEffectiveBackground, getParentWithBackground, getRGBAObject, toRgbString } from "../ColorHelper";
import { coverBackdrop, coverBackground } from "../core/coverLayer";
import { isLargeText } from "../core/textSize";

export const createContrastRule = ({ large, required, what, why }) => (block, iframeBody, ctx) => {
  const editorSettings = ctx.editorSettings;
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
    // A Cover block has no text of its own; its inner blocks are checked, as
    // are the elements of a Classic block.
    if (!element || block.name == "core/social-link" || block.name === "core/cover" || block.name === "core/freeform") return;
    // A group of pictures only has no text to read.
    if (block.innerBlocks?.length && !element.textContent.trim()) return;

    const cover = coverBackdrop(element);
    const onCover = cover ? coverBackground(cover) : null;
    // A picture, video or gradient behind the text: not one background color.
    if (cover && !onCover) return;

    const backgroundElement = cover ? element : getParentWithBackground(element);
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
      backgroundColor = onCover || getEffectiveBackground(backgroundElement);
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
    if (getRGBAObject(backgroundColor).opacity < 1) backgroundColor = onCover || getEffectiveBackground(backgroundElement);
    return fails();
  };

  const fails = () =>
    isLargeText(fontSize, fontWeight) === large && calculateContrast(elementColor, backgroundColor) < required;

  if (!isValid()) {
    return null;
  }

  return {
    what,
    why,
    // Which colors at which ratio: see inheritedColors() in SearchForProblems.
    contrast: { colors: `${toRgbString(elementColor)}/${toRgbString(backgroundColor)}`, required },
    fixComponent: (
      <ContrastFix
        block={block}
        iframeBody={iframeBody}
        backgroundColor={backgroundColor}
        currentColor={elementColor}
        required={required}
        palette={editorSettings.colors || []}
      />
    ),
    block,
  };
};

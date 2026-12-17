/**
 * WCAG 1.4.11 Non-text Contrast (added in 1.3): a button's shape (its
 * background, or its border for outline buttons) must stand out from the page
 * with at least 3:1. The text inside the button is checked by the text
 * contrast rules.
 */
import { useState } from "@wordpress/element";
import { __, sprintf } from "@wordpress/i18n";
import { Button, ColorPicker, Notice } from "@wordpress/components";
import { useDispatch } from "@wordpress/data";
import HighlightBlock from "../HighlightBlock";
import ApplyButton from "../ApplyButton";
import { SEVERITY } from "../core/settings";
import { calculateContrast, colorDistance, getParentWithBackground, suggestAccessibleColor } from "../ColorHelper";

const REQUIRED = 3;

/**
 * Colors BEARS itself applied and already checked (contrast >= 3:1 against
 * the measured page). Keyed by block; the value is the block's color
 * attributes right after the fix. While they are unchanged the button is
 * known to be fine – the rendered canvas may still show the old color for a
 * moment (theme transitions, re-render), which made the card stay.
 */
const applied = new Map();
const colorSignature = (attrs = {}) =>
  JSON.stringify([attrs.backgroundColor || "", attrs.textColor || "", attrs.gradient || "", attrs.style?.color || {}, attrs.style?.border?.color || ""]);
const TEXT_REQUIRED = 4.5;
const MAX_SWATCHES = 6;

const visible = (color) => !!color && !/rgba\([^)]*,\s*0\)$/.test(color.replace(/\s/g, "")) && color !== "transparent";
const ratioText = (ratio) => `${(Math.floor(ratio * 10) / 10).toFixed(1)}:1`;

/**
 * Colors the block itself asks for (preset slug or custom value). Read from
 * the attributes, so a fix is seen at once – the rendered button may still
 * be animating to its new color (themes add CSS transitions to buttons).
 */
const fromAttributes = (block, palette) => {
  const a = block.attributes || {};
  const preset = (slug) => palette.find((p) => p.slug === slug)?.color;
  return {
    fill: (a.backgroundColor && preset(a.backgroundColor)) || a.style?.color?.background || null,
    text: (a.textColor && preset(a.textColor)) || a.style?.color?.text || null,
  };
};

/** Colors of a rendered button: { fill, page, text } or null. */
const measure = (block, iframeBody, palette = []) => {
  const wrapper = iframeBody?.querySelector(`[data-block="${block.clientId}"]`);
  const link = wrapper?.querySelector(".wp-block-button__link") || wrapper;
  if (!link) return null;
  const style = window.getComputedStyle(link);
  const pageElement = getParentWithBackground(wrapper.parentElement || wrapper);
  if (!pageElement) return null;
  const page = window.getComputedStyle(pageElement).backgroundColor;
  let fill = style.backgroundColor;
  let kind = "background";
  if (!visible(fill)) {
    // Outline button: its border is the shape.
    if (parseFloat(style.borderTopWidth) > 0 && visible(style.borderTopColor)) {
      fill = style.borderTopColor;
      kind = "border";
    } else {
      return null; // text-only button: the text contrast rules apply
    }
  }
  // The block's own colors win over the rendered ones (see fromAttributes).
  const own = fromAttributes(block, palette);
  if (kind === "background" && own.fill && !/gradient/i.test(own.fill)) fill = own.fill;
  return { fill, page, text: own.text || style.color, kind };
};

/**
 * Text color that stays readable on `fill`: the current one if it is good
 * enough, otherwise the best palette color, otherwise white or black.
 */
const readableText = (fill, current, palette) => {
  if (calculateContrast(current, fill) >= TEXT_REQUIRED) return { color: current, keep: true };
  const fromPalette = palette
    .filter((p) => typeof p.color === "string" && /^#|^rgb/i.test(p.color))
    .map((p) => ({ slug: p.slug, color: p.color, ratio: calculateContrast(p.color, fill) }))
    .sort((a, b) => b.ratio - a.ratio)[0];
  if (fromPalette && fromPalette.ratio >= TEXT_REQUIRED) return fromPalette;
  const white = calculateContrast("#ffffff", fill);
  const black = calculateContrast("#000000", fill);
  return { color: white >= black ? "#ffffff" : "#000000" };
};

/** A tiny button drawn in the chosen colors (what the visitor will see). */
const MiniButton = ({ fill, text, label, outline = false }) => (
  <span
    className="bears-mini-button"
    style={outline ? { borderColor: fill, color: text } : { background: fill, color: text, borderColor: fill }}
    aria-hidden="true"
  >
    {label}
  </span>
);

const ButtonContrastFix = ({ block, iframeBody, colors, palette }) => {
  const { updateBlockAttributes } = useDispatch("core/block-editor");
  const isBorder = colors.kind === "border";
  const label = (block.attributes.text?.toString?.() || "").replace(/<[^>]+>/g, "").trim().slice(0, 18) || "Aa";

  // Every theme color that stands out from the page; the text color is
  // adjusted with it when needed (a dark button gets light text, and so on).
  const options = palette
    .filter((p) => typeof p.color === "string" && /^#|^rgb/i.test(p.color))
    .map((p) => ({ slug: p.slug, name: p.name || p.slug, color: p.color, ratio: calculateContrast(p.color, colors.page) }))
    .filter((p) => p.ratio >= REQUIRED)
    .map((p) => ({ ...p, text: isBorder ? { color: colors.text, keep: true } : readableText(p.color, colors.text, palette) }))
    .sort((a, b) => colorDistance(a.color, colors.fill) - colorDistance(b.color, colors.fill))
    .slice(0, MAX_SWATCHES);

  const closestColor = suggestAccessibleColor(colors.fill, colors.page, REQUIRED + 0.3) || suggestAccessibleColor(colors.fill, colors.page, REQUIRED);
  const closest = closestColor
    ? {
        name: __("Closest to the current color", "bears-accessibility"),
        color: closestColor,
        ratio: calculateContrast(closestColor, colors.page),
        text: isBorder ? { color: colors.text, keep: true } : readableText(closestColor, colors.text, palette),
      }
    : null;
  const all = [...options, ...(closest ? [closest] : [])];

  const [choice, setChoice] = useState(all[0] || null);

  // Free choice, as on the text contrast cards: any color, checked live.
  const custom = (color) => ({
    custom: true,
    name: __("Your color", "bears-accessibility"),
    color,
    ratio: calculateContrast(color, colors.page),
    text: isBorder ? { color: colors.text, keep: true } : readableText(color, colors.text, palette),
  });
  const tooLow = !!choice && choice.ratio < REQUIRED;

  const apply = () => {
    const style = { ...block.attributes.style };
    const color = { ...style.color };
    if (isBorder) {
      style.border = { ...style.border, color: choice.slug ? `var:preset|color|${choice.slug}` : choice.color };
      applied.set(block.clientId, colorSignature({ ...block.attributes, style }));
      updateBlockAttributes(block.clientId, { style });
      HighlightBlock(block, iframeBody, false);
      return;
    }
    const attrs = { gradient: undefined };
    if (choice.slug) {
      delete color.background;
      attrs.backgroundColor = choice.slug;
    } else {
      color.background = choice.color;
      attrs.backgroundColor = undefined;
    }
    delete color.gradient;
    if (!choice.text.keep) {
      if (choice.text.slug) {
        delete color.text;
        attrs.textColor = choice.text.slug;
      } else {
        color.text = choice.text.color;
        attrs.textColor = undefined;
      }
    }
    attrs.style = { ...style, color };
    applied.set(block.clientId, colorSignature({ ...block.attributes, ...attrs }));
    updateBlockAttributes(block.clientId, attrs);
    HighlightBlock(block, iframeBody, false);
  };

  return (
    <div className="bears-contrast-fix">
      <p>
        {isBorder
          ? __("Choose a border color that stands out from the page.", "bears-accessibility")
          : __("Choose a button color that stands out from the page. BEARS adjusts the text color if needed.", "bears-accessibility")}
      </p>
      {all.length > 0 ? (
        <fieldset className="bears-contrast-fix__options">
          <legend className="screen-reader-text">{__("Button color", "bears-accessibility")}</legend>
          {all.map((o) => (
            <Button
              key={o.slug || "closest"}
              className="bears-color-option"
              aria-pressed={choice === o}
              onClick={() => setChoice(o)}
            >
              <MiniButton fill={o.color} text={o.text.color} label={label} outline={isBorder} />
              <span className="bears-color-option__text">
                <span>{o.name}</span>
                <span className="bears-muted">
                  {sprintf(
                    /* translators: %s: contrast ratio such as 4.2:1 */
                    __("Contrast %s", "bears-accessibility"),
                    ratioText(o.ratio),
                  )}
                  {!o.text.keep && ` · ${__("text color adjusted", "bears-accessibility")}`}
                </span>
              </span>
            </Button>
          ))}
        </fieldset>
      ) : (
        <p>{__("No suitable theme color was found. Choose a color below.", "bears-accessibility")}</p>
      )}

      <details className="bears-contrast-fix__custom" open={all.length === 0 || undefined}>
        <summary>{__("Choose another color", "bears-accessibility")}</summary>
        <ColorPicker color={choice?.custom ? choice.color : colors.fill} onChange={(val) => setChoice(custom(val))} />
        {choice?.custom && (
          <p className="bears-contrast-fix__ratio" aria-live="polite">
            <MiniButton fill={choice.color} text={choice.text.color} label={label} outline={isBorder} />
            {sprintf(
              /* translators: 1: current contrast ratio, 2: required contrast ratio */
              __("Contrast: %1$s (needed: %2$s)", "bears-accessibility"),
              ratioText(choice.ratio),
              `${REQUIRED}:1`,
            )}
          </p>
        )}
      </details>

      {tooLow && (
        <Notice spokenMessage="" status="warning" isDismissible={false}>
          {__("The contrast is still too small!", "bears-accessibility")}
        </Notice>
      )}

      <ApplyButton
        onClick={apply}
        disabled={!choice || tooLow}
        hint={__("Pick a color with enough contrast first.", "bears-accessibility")}
      />
    </div>
  );
};

const ButtonContrast = (block, iframeBody, ctx) => {
  if (block.name !== "core/button" || !iframeBody) return null;
  // Fixed by BEARS and not changed since: no need to read the canvas again.
  if (applied.get(block.clientId) === colorSignature(block.attributes)) return null;
  const colors = measure(block, iframeBody, ctx.editorSettings?.colors || []);
  if (!colors) return null;
  let ratio;
  try {
    ratio = calculateContrast(colors.fill, colors.page);
  } catch (e) {
    return null;
  }
  if (ratio >= REQUIRED) return null;
  return {
    severity: SEVERITY.WARNING,
    what: sprintf(
      /* translators: %s: contrast ratio such as 1.8:1 */
      __("The button stands out from the page with a contrast of only %s (needed: 3:1).", "bears-accessibility"),
      ratioText(ratio),
    ),
    why: __(
      "People with low vision may not notice where the button is or that it can be clicked.",
      "bears-accessibility",
    ),
    fixComponent: (
      <ButtonContrastFix block={block} iframeBody={iframeBody} colors={colors} palette={ctx.editorSettings?.colors || []} />
    ),
    block,
  };
};
ButtonContrast.usesContext = true;

export default ButtonContrast;

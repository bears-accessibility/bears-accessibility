/**
 * Shared fix form for the two contrast rules.
 *
 * Offers, in this order: theme palette colors that pass (as swatches,
 * closest to the current color first), the closest compliant color with a
 * small safety margin above the threshold, and a free color picker.
 * The live ratio is shown so the author sees why a color passes or not.
 */
import { useState } from "@wordpress/element";
import { __, sprintf } from "@wordpress/i18n";
import { Button, ColorPicker, Notice } from "@wordpress/components";
import { useDispatch } from "@wordpress/data";
import HighlightBlock from "./HighlightBlock";
import ApplyButton from "./ApplyButton";
import { calculateContrast, colorDistance, suggestAccessibleColor } from "./ColorHelper";

/** Aim a little above the limit, so rounding or anti-aliasing does not fail it. */
const MARGIN = 0.3;
const MAX_SWATCHES = 6;

const ratioText = (ratio) => `${(Math.floor(ratio * 10) / 10).toFixed(1)}:1`;

const ContrastFix = ({ block, iframeBody, backgroundColor, currentColor, required, palette = [] }) => {
  const { updateBlockAttributes } = useDispatch("core/block-editor");

  const swatches = palette
    .filter((p) => typeof p.color === "string" && /^#|^rgb/i.test(p.color))
    .map((p) => ({ ...p, ratio: calculateContrast(p.color, backgroundColor) }))
    .filter((p) => p.ratio >= required)
    .sort((a, b) => colorDistance(a.color, currentColor) - colorDistance(b.color, currentColor))
    .slice(0, MAX_SWATCHES);

  const closest =
    suggestAccessibleColor(currentColor, backgroundColor, required + MARGIN) ||
    suggestAccessibleColor(currentColor, backgroundColor, required);

  // choice: { slug, color } for a palette color, { color } for a custom one.
  const [choice, setChoice] = useState(
    swatches[0] ? { slug: swatches[0].slug, color: swatches[0].color } : { color: closest || currentColor },
  );
  const ratio = calculateContrast(choice.color, backgroundColor);
  const tooLow = ratio < required;

  const apply = () => {
    if (block.name === "core/social-links") {
      updateBlockAttributes(block.clientId, {
        iconColor: choice.slug || undefined,
        iconColorValue: choice.color,
        customIconColor: choice.slug ? undefined : choice.color,
      });
    } else {
      const link = choice.slug ? `var:preset|color|${choice.slug}` : choice.color;
      const color = { ...block.attributes.style?.color };
      if (choice.slug) delete color.text;
      else color.text = choice.color;
      updateBlockAttributes(block.clientId, {
        textColor: choice.slug || undefined,
        style: {
          ...block.attributes.style,
          color,
          elements: {
            ...block.attributes.style?.elements,
            link: { color: { ...block.attributes.style?.elements?.link?.color, text: link } },
          },
        },
      });
    }
    HighlightBlock(block, iframeBody, false);
  };

  return (
    <div className="bears-contrast-fix">
      {swatches.length > 0 && (
        <fieldset>
          <legend>{__("Colors from your theme that are easy to read here", "bears-accessibility")}</legend>
          <div className="bears-contrast-fix__swatches">
            {swatches.map((p) => (
              <Button
                key={p.slug}
                className="bears-swatch"
                aria-pressed={choice.slug === p.slug}
                label={sprintf(
                  /* translators: 1: color name, 2: contrast ratio such as 7.1:1 */
                  __("%1$s (contrast %2$s)", "bears-accessibility"),
                  p.name || p.slug,
                  ratioText(p.ratio),
                )}
                showTooltip
                onClick={() => setChoice({ slug: p.slug, color: p.color })}
              >
                <span className="bears-swatch__chip" style={{ background: p.color }} aria-hidden="true" />
              </Button>
            ))}
          </div>
        </fieldset>
      )}

      {closest && (
        <div className="bears-contrast-fix__closest">
          <Button variant="secondary" onClick={() => setChoice({ color: closest })}>
            {__("Use the closest compliant color", "bears-accessibility")}
          </Button>
        </div>
      )}

      <p className="bears-contrast-fix__ratio" aria-live="polite">
        <span className="bears-swatch__chip" style={{ background: choice.color }} aria-hidden="true" />
        {sprintf(
          /* translators: 1: current contrast ratio, 2: required contrast ratio */
          __("Contrast: %1$s (needed: %2$s)", "bears-accessibility"),
          ratioText(ratio),
          `${required}:1`,
        )}
      </p>

      <details className="bears-contrast-fix__custom">
        <summary>{__("Choose another color", "bears-accessibility")}</summary>
        <ColorPicker color={choice.color} onChange={(val) => setChoice({ color: val })} />
      </details>

      {tooLow && (
        <Notice spokenMessage="" status="warning" isDismissible={false}>
          {__("The contrast is still too small!", "bears-accessibility")}
        </Notice>
      )}

      <ApplyButton
        onClick={apply}
        disabled={tooLow}
        hint={__("Pick a color with enough contrast first.", "bears-accessibility")}
      />
    </div>
  );
};

export default ContrastFix;

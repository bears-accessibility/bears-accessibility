/**
 * Shared fix form for the two contrast rules.
 *
 * Offers one row of four: the current color, the closest compliant color
 * (a small safety margin above the threshold) and theme palette colors that
 * pass, closest first. A free picker, starting from the chosen color, waits
 * under "Choose another color".
 * The live ratio is shown so the author sees why a color passes or not.
 */
import { useState } from "@wordpress/element";
import { __, sprintf } from "@wordpress/i18n";
import { Button, ColorPicker, Notice } from "@wordpress/components";
import HighlightBlock from "./HighlightBlock";
import ApplyButton from "./ApplyButton";
import { calculateContrast, colorDistance, suggestAccessibleColor } from "./ColorHelper";
import { useBlockActions } from "./core/blockActions";
import { isVirtualId } from "./core/htmlSource";

/** Aim a little above the limit, so rounding or anti-aliasing does not fail it. */
const MARGIN = 0.3;
const MAX_SWATCHES = 6;

const ratioText = (ratio) => `${(Math.floor(ratio * 10) / 10).toFixed(1)}:1`;

const ContrastFix = ({ block, iframeBody, backgroundColor, currentColor, required, palette = [], onApply }) => {
  const { updateBlockAttributes } = useBlockActions();

  const swatches = palette
    .filter((p) => typeof p.color === "string" && /^#|^rgb/i.test(p.color))
    .map((p) => ({ ...p, ratio: calculateContrast(p.color, backgroundColor) }))
    .filter((p) => p.ratio >= required)
    .sort((a, b) => colorDistance(a.color, currentColor) - colorDistance(b.color, currentColor))
    .slice(0, MAX_SWATCHES);

  const closest =
    suggestAccessibleColor(currentColor, backgroundColor, required + MARGIN) ||
    suggestAccessibleColor(currentColor, backgroundColor, required);

  // choice: { slug, color } for a palette color, { color, kind } otherwise.
  // Default: the closest compliant color (the smallest change to the design).
  // The same card can stay for the next part of the text: a choice made for
  // other colors must not stick.
  const colors = `${currentColor}|${backgroundColor}|${required}`;
  const [chosen, setChosen] = useState({ colors: "", choice: null });
  const choice =
    chosen.colors === colors
      ? chosen.choice
      : closest ? { color: closest, kind: "closest" } : swatches[0] ? { slug: swatches[0].slug, color: swatches[0].color } : { color: currentColor, kind: "custom" };
  const setChoice = (next) => setChosen({ colors, choice: next });
  const ratio = calculateContrast(choice.color, backgroundColor);
  const tooLow = ratio < required;
  const currentRatio = calculateContrast(currentColor, backgroundColor);

  const apply = () => {
    if (onApply) {
      onApply(choice.color); // one part of the text
      return;
    }
    if (isVirtualId(block.clientId)) {
      updateBlockAttributes(block.clientId, { htmlColor: choice.color });
    } else if (block.name === "core/social-links") {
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

  const Swatch = ({ color, name, spoken, ratioValue, pressed, onClick, failing }) => (
    <Button
      className={`bears-swatch${failing ? " is-failing" : ""}`}
      aria-pressed={onClick ? !!pressed : undefined}
      aria-disabled={onClick ? undefined : true}
      label={sprintf(
        /* translators: 1: color name, 2: contrast ratio such as 7.1:1 */
        __("%1$s (contrast %2$s)", "bears-accessibility"),
        spoken || name,
        ratioText(ratioValue),
      )}
      onClick={onClick}
    >
      <span className="bears-swatch__chip" style={{ background: color }} aria-hidden="true" />
      <span className="bears-swatch__name" aria-hidden="true">
        {name}
        <br />
        {failing ? `✗ ${ratioText(ratioValue)}` : ratioText(ratioValue)}
      </span>
    </Button>
  );

  // One row of four: "Now" and three choices. A custom color takes the last
  // place. "Choose another color" opens only the picker, which starts from the color
  // chosen in the row.
  const slots = 3 - (closest ? 1 : 0) - (choice.kind === "custom" ? 1 : 0);
  const rowSwatches = swatches.slice(0, Math.max(0, slots));
  const paletteSwatch = (p) => (
    <Swatch
      key={p.slug}
      color={p.color}
      name={p.name || p.slug}
      ratioValue={p.ratio}
      pressed={choice.slug === p.slug}
      onClick={() => setChoice({ slug: p.slug, color: p.color })}
    />
  );

  return (
    <div className="bears-contrast-fix">
      <fieldset>
        <legend>
          {sprintf(
            /* translators: %s: required contrast ratio such as 4.5:1 */
            __("Choose a color that is easy to read here (at least %s):", "bears-accessibility"),
            `${required}:1`,
          )}
        </legend>
        <div className="bears-contrast-fix__swatches">
          <Swatch color={currentColor} name={__("Now", "bears-accessibility")} ratioValue={currentRatio} failing />
          {closest && (
            <Swatch
              color={closest}
              // Not a theme color, so it has no name of its own: a short word
              // that fits in every language; the code is in the label.
              name={__("Similar", "bears-accessibility")}
              spoken={sprintf(
                /* translators: %s: color code such as #8B8B8B */
                __("Closest to the current color, %s", "bears-accessibility"),
                closest.toUpperCase(),
              )}
              ratioValue={calculateContrast(closest, backgroundColor)}
              pressed={choice.kind === "closest"}
              onClick={() => setChoice({ color: closest, kind: "closest" })}
            />
          )}
          {rowSwatches.map(paletteSwatch)}
          {choice.kind === "custom" && (
            <Swatch color={choice.color} name={__("Custom", "bears-accessibility")} ratioValue={ratio} pressed failing={tooLow} onClick={() => {}} />
          )}
        </div>
      </fieldset>

      <details className="bears-issue__more bears-more bears-contrast-fix__custom">
        <summary>{__("Choose another color", "bears-accessibility")}</summary>
        <ColorPicker color={choice.color} onChange={(val) => setChoice({ color: val, kind: "custom" })} />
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

/**
 * The two color repairs for text written on a Cover picture: a background color
 * behind the text, or another text color. The first is measured as a contrast
 * ratio; the second as the share of the picture where the text is readable.
 */
import { useState } from "@wordpress/element";
import { __, sprintf } from "@wordpress/i18n";
import { Button, ColorPicker, Notice } from "@wordpress/components";
import { useSelect } from "@wordpress/data";
import ApplyButton from "./ApplyButton";
import { calculateContrast } from "./ColorHelper";
import { READABLE_SHARE, readableShare } from "./core/checks18";
import { useBlockActions } from "./core/blockActions";

const MAX_SWATCHES = 4;

const ratioText = (ratio) => `${(Math.floor(ratio * 10) / 10).toFixed(1)}:1`;
const shareText = (share) => `${Math.floor(share * 100)}%`;

/** Black, white and the theme colors, each color once. */
const choicesFrom = (palette) => {
  const all = [
    { slug: "", color: "#000000", name: __("Black", "bears-accessibility") },
    { slug: "", color: "#ffffff", name: __("White", "bears-accessibility") },
    ...palette.filter((p) => typeof p.color === "string" && /^#|^rgb/i.test(p.color)),
  ];
  return all.filter((p, i) => all.findIndex((q) => q.color.toLowerCase() === p.color.toLowerCase()) === i);
};

/** Block attributes that set the text color and, optionally, the background. */
export const colorAttributes = (attributes, text, background) => {
  const color = { ...attributes.style?.color };
  const next = {};
  const link = { ...attributes.style?.elements?.link };
  if (text) {
    delete color.text;
    if (!text.slug) color.text = text.color;
    next.textColor = text.slug || undefined;
    link.color = { ...link.color, text: text.slug ? `var:preset|color|${text.slug}` : text.color };
  }
  if (background) {
    delete color.background;
    delete color.gradient;
    if (!background.slug) color.background = background.color;
    next.backgroundColor = background.slug || undefined;
    next.gradient = undefined;
  }
  next.style = { ...attributes.style, color, ...(text ? { elements: { ...attributes.style?.elements, link } } : {}) };
  return next;
};

const Swatches = ({ legend, items, selected, onSelect }) => (
  <fieldset>
    <legend>{legend}</legend>
    <div className="bears-contrast-fix__swatches">
      {items.map((item) => (
        <Button
          key={item.color}
          className={`bears-swatch${item.failing ? " is-failing" : ""}`}
          aria-pressed={selected?.toLowerCase() === item.color.toLowerCase()}
          label={`${item.name} (${item.score})`}
          onClick={() => onSelect(item)}
        >
          <span className="bears-swatch__chip" style={{ background: item.color }} aria-hidden="true" />
          <span className="bears-swatch__name" aria-hidden="true">
            {item.name}
            <br />
            {item.failing ? `✗ ${item.score}` : item.score}
          </span>
        </Button>
      ))}
    </div>
  </fieldset>
);

const Custom = ({ color, onChange }) => (
  <details className="bears-issue__more bears-more bears-contrast-fix__custom">
    <summary>{__("Choose another color", "bears-accessibility")}</summary>
    <ColorPicker color={color} onChange={onChange} />
  </details>
);

const useApplyToTexts = (clientIds, onDone) => {
  const { updateBlockAttributes } = useBlockActions();
  const blocks = useSelect((select) => clientIds.map((id) => select("core/block-editor").getBlock(id)), [clientIds.join()]);
  return (text, background) => {
    const found = blocks.filter(Boolean);
    if (!found.length) return false;
    found.forEach((b) => {
      // Text and background are always both specified (WCAG failure F24):
      // an inherited text color is written out, the block's own one stays.
      const own = text?.keep && (b.attributes.textColor || b.attributes.style?.color?.text);
      updateBlockAttributes(b.clientId, colorAttributes(b.attributes, own ? null : text, background));
    });
    onDone();
  };
};

export const TextBackgroundFix = ({ clientIds, currentColor, required, palette = [], onDone }) => {
  const apply = useApplyToTexts(clientIds, onDone);
  const current = { slug: "", color: currentColor, name: __("Now", "bears-accessibility"), keep: true };
  const backgrounds = choicesFrom(palette);
  // Start with a background that the current text color already works on.
  const [background, setBackground] = useState(
    () => backgrounds.find((c) => calculateContrast(currentColor, c.color) >= required) || backgrounds[0],
  );
  const [picked, setPicked] = useState(null);
  const texts = [current, ...choicesFrom([]).filter((c) => c.color.toLowerCase() !== currentColor.toLowerCase())];
  const passing = (c) => calculateContrast(c.color, background.color) >= required;
  // The author's own choice stays; otherwise the first color that passes.
  const text = picked || texts.find(passing) || current;
  const ready = passing(text);
  // The text color row opens by itself only when the current color fails.
  const [opened, setOpened] = useState(false);
  const mustOpen = !passing(current);
  const known = choicesFrom(palette).find((c) => c.color.toLowerCase() === text.color.toLowerCase());
  const textName = known ? known.name || known.slug : text.color;

  const asItem = (color, other) => {
    const ratio = calculateContrast(color.color, other);
    return { ...color, name: color.name || color.slug, score: ratioText(ratio), failing: ratio < required };
  };
  const shown = backgrounds
    .filter((c) => calculateContrast(currentColor, c.color) >= required || c.color === "#000000" || c.color === "#ffffff")
    .slice(0, MAX_SWATCHES);

  return (
    <div className="bears-contrast-fix">
      <Swatches
        legend={__("Background behind the text:", "bears-accessibility")}
        items={shown.map((c) => asItem(c, text.color))}
        selected={background.color}
        onSelect={setBackground}
      />
      <Custom color={background.color} onChange={(color) => setBackground({ slug: "", color })} />
      <details
        className="bears-issue__more bears-more bears-contrast-fix__text"
        open={mustOpen || opened}
        onToggle={(e) => setOpened(e.target.open)}
      >
        <summary>{sprintf(/* translators: %s: color name */ __("Text color: %s – change", "bears-accessibility"), textName)}</summary>
        <Swatches
          legend={__("Text color:", "bears-accessibility")}
          items={texts.map((c) => asItem(c, background.color))}
          selected={text.color}
          onSelect={setPicked}
        />
      </details>
      {!ready && (
        <Notice spokenMessage="" status="warning" isDismissible={false}>
          {__("The contrast is still too small!", "bears-accessibility")}
        </Notice>
      )}
      <ApplyButton
        label={__("Add the background", "bears-accessibility")}
        onClick={() => apply(text, background)}
        disabled={!ready}
        hint={__("Pick a color with enough contrast first.", "bears-accessibility")}
      />
    </div>
  );
};

export const TextColorFix = ({ clientIds, samples, overlay, opacity, required, palette = [], onDone }) => {
  const apply = useApplyToTexts(clientIds, onDone);
  const shareOf = (color) => readableShare(samples, color, overlay, opacity, required);
  const passing = choicesFrom(palette)
    .map((c) => ({ ...c, share: shareOf(c.color) }))
    .filter((c) => c.share >= READABLE_SHARE)
    .sort((a, b) => b.share - a.share)
    .slice(0, MAX_SWATCHES);
  const [choice, setChoice] = useState(() => passing[0] || { slug: "", color: "#ffff00" });
  const share = shareOf(choice.color);
  const ready = share >= READABLE_SHARE;

  return (
    <div className="bears-contrast-fix">
      {passing.length ? (
        <Swatches
          legend={__("Text color (share of the picture where it is readable):", "bears-accessibility")}
          items={passing.map((c) => ({ ...c, name: c.name || c.slug, score: shareText(c.share) }))}
          selected={choice.color}
          onSelect={setChoice}
        />
      ) : (
        <p>{__("No ready color is readable on this picture. Try your own, or put a background behind the text.", "bears-accessibility")}</p>
      )}
      <Custom color={choice.color} onChange={(color) => setChoice({ slug: "", color })} />
      <p>
        {sprintf(
          /* translators: %s: percentage such as 62% */
          __("The chosen color is readable on %s of the picture.", "bears-accessibility"),
          shareText(share),
        )}
      </p>
      <ApplyButton
        label={__("Change the text color", "bears-accessibility")}
        onClick={() => apply(choice, null)}
        disabled={!ready}
        hint={__("Pick a color that is readable on at least 90% of the picture.", "bears-accessibility")}
      />
    </div>
  );
};

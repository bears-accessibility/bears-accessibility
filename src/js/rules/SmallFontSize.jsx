import { useState } from "@wordpress/element";
import { __, sprintf } from "@wordpress/i18n";
import { FontSizePicker, Notice, SelectControl } from "@wordpress/components";
import HighlightBlock from "../HighlightBlock";
import { SEVERITY } from "../core/settings";
import ApplyButton from "../ApplyButton";
import { useBlockActions } from "../core/blockActions";
import { isVirtualId } from "../core/htmlSource";
import { measureHtmlElement } from "../core/htmlMeasure";

const convertFontSizeToPx = (fontSize, element) => {
  if (typeof fontSize === "number") return fontSize;
  if (typeof fontSize !== "string") return null;
  const value = parseFloat(fontSize);

  const rootFontSize = parseFloat(
    window.getComputedStyle(document.documentElement).fontSize,
  );

  const parentFontSize = parseFloat(
    window.getComputedStyle(element.parentElement).fontSize,
  );

  if (fontSize.endsWith("px")) return value;
  if (fontSize.endsWith("rem")) return value * rootFontSize;
  if (fontSize.endsWith("em")) return value * parentFontSize;
  if (fontSize.endsWith("vw")) return (value * window.innerWidth) / 100;
  if (fontSize.endsWith("vh")) return (value * window.innerHeight) / 100;
  return null;
};

/** Default suggestion: 16 px, the usual browser body text size. */
const READABLE_SIZE = "16px";
const READABLE_PX = 16;
const CUSTOM = "__custom";

/** Pixel size of a preset; fluid presets use the minimum of clamp(). */
const presetPx = (preset, element) => {
  const size = preset?.fluid?.min || preset?.size;
  if (!size) return null;
  const clamp = typeof size === "string" && size.match(/clamp\(\s*([\d.]+(?:px|rem|em))/);
  return convertFontSizeToPx(clamp ? clamp[1] : size, element);
};

export const FontSizeFix = ({ block, iframeBody, presetFontSizes, element, onApply }) => {
  // Readable theme presets as one-click buttons; the smallest one that is at
  // least 16 px is preselected, so a simple user only has to press Apply.
  const readable = (presetFontSizes || [])
    .map((p) => ({ ...p, px: presetPx(p, element) }))
    .filter((p) => p.px && p.px >= 12);
  const preferred =
    readable.filter((p) => p.px >= READABLE_PX).sort((a, b) => a.px - b.px)[0] || null;

  // choice: { slug } for a preset, or { size } for a custom size.
  const [choice, setChoice] = useState(preferred ? { slug: preferred.slug } : { size: READABLE_SIZE });
  const [custom, setCustom] = useState(!preferred);
  const { updateBlockAttributes } = useBlockActions();

  const customPx = choice.size ? convertFontSizeToPx(choice.size, element) : null;
  const tooSmall = !!choice.size && customPx !== null && customPx < 12;

  const apply = () => {
    const typography = { ...block.attributes.style?.typography };
    if (choice.slug) delete typography.fontSize;
    else typography.fontSize = choice.size;
    const size = () => (choice.slug ? `${Math.round(readable.find((p) => p.slug === choice.slug).px)}px` : choice.size);
    if (onApply) {
      onApply(size()); // one part of the text
      return;
    }
    if (isVirtualId(block.clientId)) {
      // HTML has no theme presets: the size itself is written.
      updateBlockAttributes(block.clientId, { htmlFontSize: size() });
    } else {
      updateBlockAttributes(block.clientId, {
        fontSize: choice.slug || undefined,
        style: { ...block.attributes.style, typography },
      });
    }
    HighlightBlock(block, iframeBody, false);
  };

  return (
    <div className="bears-font-fix">
      {readable.length > 0 && (
        <SelectControl
          label={__("Choose a readable size:", "bears-accessibility")}
          value={custom ? CUSTOM : choice.slug}
          options={[
            ...readable.map((p) => ({
              value: p.slug,
              // The size in px helps to choose: theme names (Small, Medium…) say little.
              label:
                preferred && p.slug === preferred.slug
                  ? sprintf(
                      /* translators: 1: size name, 2: size in px */
                      __("%1$s · %2$d px (recommended)", "bears-accessibility"),
                      p.name || p.slug,
                      Math.round(p.px),
                    )
                  : `${p.name || p.slug} · ${Math.round(p.px)} px`,
            })),
            { value: CUSTOM, label: __("Custom…", "bears-accessibility") },
          ]}
          onChange={(v) => {
            if (v === CUSTOM) {
              setCustom(true);
              setChoice({ size: READABLE_SIZE });
            } else {
              setCustom(false);
              setChoice({ slug: v });
            }
          }}
          __next40pxDefaultSize
          __nextHasNoMarginBottom
        />
      )}

      {custom && (
        <FontSizePicker
          value={choice.size}
          // The slider can return a bare number: store it with a unit.
          onChange={(value) => setChoice({ size: typeof value === "number" ? `${value}px` : value })}
          withSlider
          withReset={false}
          disableCustomFontSizes={false}
          fontSizes={[]}
        />
      )}

      {tooSmall && (
        <Notice spokenMessage="" status="warning" isDismissible={false}>
          {__("The font size is too small!", "bears-accessibility")}
        </Notice>
      )}

      <ApplyButton
        disabled={tooSmall}
        hint={__("Choose a size of at least 12 px.", "bears-accessibility")}
        onClick={apply}
      />
    </div>
  );
};

const SmallFontSize = (block, iframeBody, editorSettings) => {
  let fontSize;
  const presetFontSizes = editorSettings.fontSizes;
  if (!presetFontSizes) return;

  const virtual = isVirtualId(block.clientId);
  const measured = virtual ? measureHtmlElement(block, iframeBody) : null;
  // For an HTML element the body stands in when a CSS length has to be resolved.
  const element = virtual
    ? measured && iframeBody.firstElementChild
    : iframeBody.querySelector(`[data-block="${block.clientId}"]`);

  if (!element) return;

  const isValid = () => {
    if (measured) {
      fontSize = measured.fontSize;
      return !!measured.text && measured.ownSize && fontSize < 12;
    }
    if (block.attributes?.fontSize) {
      const preset = presetFontSizes.find((f) => f.slug == block.attributes.fontSize);
      if (!preset) return;
      fontSize = preset.fluid?.min || preset.size;
      const clamp = typeof fontSize === "string" && fontSize.match(/clamp\(\s*([\d.]+(?:px|rem|em))/);
      if (clamp) fontSize = clamp[1];
    } else if (block.attributes?.style?.typography?.fontSize) {
      fontSize = block.attributes.style.typography.fontSize;
    } else {
      return;
    }
    fontSize = convertFontSizeToPx(fontSize, element);
    if (fontSize < 12) return true;
  };

  if (!isValid()) {
    return null;
  }

  const what = __(
    "No text should be smaller than 9pt (12 px) and body text should be at least 12 points (pt), or around 16 pixels (px)",
    "bears-accessibility",
  );
  const why = __(
    "Users with visual impairments may struggle to read very small text, so setting a minimum font size ensures that everyone, including those with disabilities, can access the content.",
    "bears-accessibility",
  );

  return {
    severity: SEVERITY.WARNING,
    what,
    why,
    fixComponent: (
      <FontSizeFix
        block={block}
        iframeBody={iframeBody}
        currentFontSize={fontSize}
        presetFontSizes={presetFontSizes}
        element={element}
      />
    ),
    block,
  };
};

export default SmallFontSize;

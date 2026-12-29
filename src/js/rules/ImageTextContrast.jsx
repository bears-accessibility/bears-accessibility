/**
 * Text written on the picture of a Cover block (WCAG 1.4.3): the picture and
 * the color layer over it are compared with the text color, point by point.
 */
import { useState } from "@wordpress/element";
import { __, sprintf } from "@wordpress/i18n";
import ApplyButton from "../ApplyButton";
import HighlightBlock from "../HighlightBlock";
import ReviewedButton from "../ReviewedButton";
import WayButtons from "../WayButtons";
import { TextBackgroundFix, TextColorFix } from "../CoverColorFix";
import { SEVERITY } from "../core/settings";
import { coverLayers } from "../core/coverLayer";
import { imageSamples } from "../core/imageSample";
import { layerFor, READABLE_SHARE, readableShare } from "../core/checks18";
import { isLargeText } from "../core/textSize";
import { getRGBAObject } from "../ColorHelper";
import { isReviewed } from "../core/reviewed";
import { useBlockActions } from "../core/blockActions";

/** The text elements of the Cover that lie directly on its picture. */
const textsOn = (cover) =>
  [...cover.querySelectorAll(".wp-block-cover__inner-container p, .wp-block-cover__inner-container h1, .wp-block-cover__inner-container h2, .wp-block-cover__inner-container h3, .wp-block-cover__inner-container h4, .wp-block-cover__inner-container h5, .wp-block-cover__inner-container h6, .wp-block-cover__inner-container li")]
    .filter((el) => {
      if (!el.textContent.trim() || el.closest(".wp-block-cover") !== cover) return false;
      for (let node = el; node && node !== cover; node = node.parentElement) {
        if (getRGBAObject(window.getComputedStyle(node).backgroundColor).opacity >= 0.8) return false;
      }
      return true;
    });

const LayerFix = ({ block, fix, onDone }) => {
  const { updateBlockAttributes } = useBlockActions();
  const dark = fix.overlay[0] === 0;
  return (
    <>
      <p>
        {sprintf(
          dark
            ? /* translators: %d: percentage */ __("A %d%% dark layer over the picture makes the text readable. The picture stays.", "bears-accessibility")
            : /* translators: %d: percentage */ __("A %d%% light layer over the picture makes the text readable. The picture stays.", "bears-accessibility"),
          fix.dim,
        )}
      </p>
      <ApplyButton
        label={dark ? __("Darken the picture", "bears-accessibility") : __("Lighten the picture", "bears-accessibility")}
        onClick={() => {
          updateBlockAttributes(block.clientId, {
            dimRatio: fix.dim,
            overlayColor: undefined,
            gradient: undefined,
            customGradient: undefined,
            customOverlayColor: dark ? "#000000" : "#ffffff",
            isUserOverlayColor: true,
          });
          onDone();
        }}
      />
    </>
  );
};

const FixComponent = ({ block, iframeBody, certain, fix, color, required, clientIds, samples, overlay, opacity, palette }) => {
  const [way, setWay] = useState(fix ? "layer" : "background");
  const onDone = () => HighlightBlock(block, iframeBody, false);
  const texts = { clientIds, required, palette, onDone };
  const ways = [
    fix && { value: "layer", label: __("Layer on the picture", "bears-accessibility") },
    { value: "background", label: __("Background behind the text", "bears-accessibility") },
    { value: "text", label: __("Another text color", "bears-accessibility") },
  ];
  return (
    <div>
      <div className="bears-way-current" tabIndex={-1}>
        {way === "layer" && <LayerFix block={block} fix={fix} onDone={onDone} />}
        {way === "background" && <TextBackgroundFix {...texts} currentColor={color} />}
        {way === "text" && <TextColorFix {...texts} samples={samples} overlay={overlay} opacity={opacity} />}
      </div>
      <WayButtons ways={ways} current={way} onChange={setWay} />
      {!certain && <ReviewedButton block={block} iframeBody={iframeBody} ruleId="ImageTextContrast" />}
    </div>
  );
};

/** rgb()/rgba() of the canvas as #rrggbb, the form block attributes and the color picker use. */
const toHex = (css) => {
  const { red, green, blue } = getRGBAObject(css);
  return `#${[red, green, blue].map((c) => Math.round(c).toString(16).padStart(2, "0")).join("")}`;
};

const ImageTextContrast = (block, iframeBody, ctx) => {
  if (block.name !== "core/cover") return null;
  const cover = iframeBody?.querySelector(`[data-block="${block.clientId}"]`);
  if (!cover?.classList.contains("wp-block-cover")) return null;
  const { image, overlay, opacity, gradient } = coverLayers(cover);
  if (!image || gradient) return null;
  const texts = textsOn(cover);
  if (!texts.length) return null;
  const samples = imageSamples(image);
  if (!Array.isArray(samples)) return null;

  // The text that needs the strongest layer decides.
  let worst = null;
  let strictest = 0;
  const failing = new Set();
  for (const el of texts) {
    const style = window.getComputedStyle(el);
    const color = style.color;
    const required = isLargeText(parseFloat(style.fontSize), parseInt(style.fontWeight, 10)) ? 3 : 4.5;
    const share = readableShare(samples, color, overlay, opacity, required);
    if (share >= READABLE_SHARE) continue;
    strictest = Math.max(strictest, required);
    const id = el.closest("[data-block]")?.getAttribute("data-block");
    if (id && id !== block.clientId) failing.add(id);
    if (!worst || share < worst.share) worst = { share, color: toHex(color), fix: layerFor(samples, color, required) };
  }
  if (!worst) return null;
  // Readable on no point of the picture: a certain failure, wherever the text lies.
  const certain = worst.share === 0;
  if (!certain && isReviewed(block, "ImageTextContrast")) return null;

  return {
    severity: certain ? SEVERITY.ERROR : SEVERITY.WARNING,
    what: "",
    why: __(
      "Parts of the picture are too close to the color of the text. People with low vision may not be able to read it there.",
      "bears-accessibility",
    ),
    fixComponent: (
      <FixComponent
        block={block}
        iframeBody={iframeBody}
        certain={certain}
        fix={worst.fix}
        color={worst.color}
        required={strictest}
        clientIds={[...failing]}
        samples={samples}
        overlay={overlay}
        opacity={opacity}
        palette={ctx.editorSettings?.colors || []}
      />
    ),
    block,
  };
};

export default ImageTextContrast;

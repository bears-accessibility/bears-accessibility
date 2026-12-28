/**
 * Block-model extensions BEARS needs so that its fixes survive save/reload:
 *  1. a persisted "decorative" flag on image-like blocks
 *     (BEARS 1.0 wrote bears_accessibility_isDecorativeImage without
 *      registering it, so the flag was dropped on save and the issue came back);
 *  2. a rich-text format for <span lang="…" class="bears-lang"> (R4).
 */
import { addFilter } from "@wordpress/hooks";
import { getBlockType } from "@wordpress/blocks";
import { registerFormatType } from "@wordpress/rich-text";
import { hash } from "./text";
import { DECORATIVE_ATTR } from "./attributeNames";

export { DECORATIVE_ATTR };
export const IMAGE_BLOCKS = ["core/image", "core/cover", "core/media-text"];

addFilter(
  "blocks.registerBlockType",
  "bears-accessibility/decorative-attribute",
  (blockSettings, name) => {
    if (!IMAGE_BLOCKS.includes(name)) return blockSettings;
    return {
      ...blockSettings,
      attributes: {
        ...blockSettings.attributes,
        [DECORATIVE_ATTR]: { type: "boolean", default: false },
      },
    };
  },
);

/**
 * "Checked by the editor" marks: a rule that cannot be certain (an animated
 * GIF that stops in time, a video without speech, a "list" that is not one)
 * offers "This is fine here"; the choice is stored on the block so it
 * survives saving and reloading, with or without AI.
 */
export const REVIEWED_ATTR = "bears_accessibility_reviewed";
export const REVIEWABLE_BLOCKS = ["core/image", "core/video", "core/paragraph", "core/heading", "core/list-item"];

addFilter(
  "blocks.registerBlockType",
  "bears-accessibility/reviewed-attribute",
  (blockSettings, name) => {
    if (!REVIEWABLE_BLOCKS.includes(name)) return blockSettings;
    return {
      ...blockSettings,
      attributes: {
        ...blockSettings.attributes,
        [REVIEWED_ATTR]: { type: "array", default: [] },
      },
    };
  },
);

/**
 * A mark is "rule:fingerprint" of the block's content: when the block changes,
 * the mark no longer matches and the issue is checked again.
 */
export const blockFingerprint = (block) => {
  const attrs = {};
  for (const [k, v] of Object.entries(block?.attributes || {})) {
    if (k === REVIEWED_ATTR) continue;
    attrs[k] = v && typeof v.toHTMLString === "function" ? v.toHTMLString() : v;
  }
  return hash(JSON.stringify(attrs));
};

const marksOf = (block) => (Array.isArray(block?.attributes?.[REVIEWED_ATTR]) ? block.attributes[REVIEWED_ATTR] : []);

export const isReviewed = (block, ruleId) => marksOf(block).includes(`${ruleId}:${blockFingerprint(block)}`);

/** Rule IDs marked "not a problem here" on this block that are still valid. */
export const reviewedRules = (block) => {
  const fp = blockFingerprint(block);
  return marksOf(block)
    .filter((m) => m.endsWith(`:${fp}`))
    .map((m) => m.slice(0, m.lastIndexOf(":")));
};

export const reviewedAttributes = (block, ruleId) => ({
  [REVIEWED_ATTR]: [...marksOf(block).filter((m) => !m.startsWith(`${ruleId}:`)), `${ruleId}:${blockFingerprint(block)}`],
});

/** Takes the mark back ("Show again"). */
export const unreviewedAttributes = (block, ruleId) => ({
  [REVIEWED_ATTR]: marksOf(block).filter((m) => !m.startsWith(`${ruleId}:`)),
});

registerFormatType("bears-accessibility/lang", {
  title: "Language",
  tagName: "span",
  className: "bears-lang",
  attributes: { lang: "lang" },
  edit: () => null,
});

/**
 * WordPress core is adding its own "Mark as decorative" control. Instead of
 * hard-coding an attribute name that may change, look it up in the block
 * schema at runtime (any attribute whose name contains "decorativ").
 */
export const coreDecorativeAttr = (blockName) => {
  const attrs = getBlockType(blockName)?.attributes || {};
  return (
    Object.keys(attrs).find((k) => /decorativ/i.test(k) && k !== DECORATIVE_ATTR) || null
  );
};

/**
 * Single source of truth: if WordPress core has its own decorative attribute,
 * ONLY that one counts (so unticking core's "Mark as decorative" brings the
 * missing-alt issue back even if BEARS had set its own flag earlier).
 * The BEARS attribute is used only where core has none.
 */
export const isMarkedDecorative = (block) => {
  const core = coreDecorativeAttr(block.name);
  if (core) return !!block.attributes?.[core];
  return !!block.attributes?.[DECORATIVE_ATTR];
};

/** Attributes that mark an image decorative (alt="" + flag). */
export const decorativeAttributes = (block, value = true) => {
  const core = coreDecorativeAttr(block.name);
  const altKey = block.name === "core/media-text" ? "mediaAlt" : "alt";
  return {
    ...(value ? { [altKey]: "" } : {}),
    // Where core has its own attribute, only that one is written (the old
    // BEARS flag is cleared so it cannot come back on later).
    ...(core ? { [core]: value, [DECORATIVE_ATTR]: false } : { [DECORATIVE_ATTR]: value }),
  };
};

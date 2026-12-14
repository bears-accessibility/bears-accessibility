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

export const DECORATIVE_ATTR = "bears_accessibility_isDecorativeImage";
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

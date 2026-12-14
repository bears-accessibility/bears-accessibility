/**
 * BEARS 1.0.x marked decorative images with its own attribute. When WordPress
 * core has its own decorative attribute, only that one counts, so an old BEARS
 * flag would be ignored and the image reported again. Move it over once.
 *
 * Pure function (no WordPress imports) so it can be unit-tested.
 *
 * @param {Object}      block    Block with name and attributes.
 * @param {string|null} coreAttr Name of core's decorative attribute, if any.
 * @param {string}      legacy   Name of the old BEARS attribute.
 * @return {Object|null} Attributes to set, or null when nothing to migrate.
 */
export const legacyDecorativeFix = (block, coreAttr, legacy) => {
  const a = block?.attributes || {};
  if (!coreAttr || !a[legacy]) return null;
  const altKey = block.name === "core/media-text" ? "mediaAlt" : "alt";
  // Old flag already superseded by core, or contradicted by a real alt text:
  // only drop the old flag.
  if (a[coreAttr] || (a[altKey] || "").trim()) return { [legacy]: false };
  return { [coreAttr]: true, [legacy]: false, [altKey]: "" };
};

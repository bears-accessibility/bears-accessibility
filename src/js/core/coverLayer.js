/**
 * What lies behind text inside a Cover block, read from the editor canvas.
 * The color layer and the picture of a Cover are siblings of the text, not its
 * ancestors, so they cannot be found by walking up the parents.
 */
import { getEffectiveBackground, getRGBAObject } from "../ColorHelper";

/** The Cover element whose own layers are behind `element`, or null. */
export const coverBackdrop = (element) => {
  for (let node = element; node; node = node.parentElement) {
    if (node.classList?.contains("wp-block-cover")) return node;
    // An opaque background in between hides the Cover's layers.
    if (getRGBAObject(window.getComputedStyle(node).backgroundColor).opacity >= 1) return null;
  }
  return null;
};

const own = (cover, selector) => [...cover.children].find((child) => child.matches?.(selector)) || null;

/** The picture, video and color layer of a Cover element. */
export const coverLayers = (cover) => {
  const media = own(cover, "img.wp-block-cover__image-background, video.wp-block-cover__video-background, div.wp-block-cover__image-background");
  const tint = own(cover, ".wp-block-cover__background");
  let image = "";
  if (media?.tagName === "IMG") image = media.currentSrc || media.getAttribute("src") || "";
  else if (media?.tagName === "DIV") image = /url\(["']?(.*?)["']?\)/.exec(window.getComputedStyle(media).backgroundImage)?.[1] || "";
  const style = tint ? window.getComputedStyle(tint) : null;
  const color = style ? getRGBAObject(style.backgroundColor) : null;
  return {
    media: !!media,
    image,
    gradient: !!style && /gradient/.test(style.backgroundImage || ""),
    overlay: color
      ? [color.red, color.green, color.blue]
      : [0, 0, 0],
    opacity: color ? color.opacity * (parseFloat(style.opacity) || 0) : 0,
  };
};

/** One background color for a Cover without picture, else null. */
export const coverBackground = (cover) => {
  const { media, gradient, overlay, opacity } = coverLayers(cover);
  if (media || gradient) return null;
  const under = getRGBAObject(getEffectiveBackground(cover));
  const [r, g, b] = [under.red, under.green, under.blue].map((c, i) => Math.round(overlay[i] * opacity + c * (1 - opacity)));
  return `rgb(${r},${g},${b})`;
};

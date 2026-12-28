/**
 * Parts of a text with a look of their own: a colored or smaller <span>, a
 * highlighted <mark>. The block-wide checks do not see them.
 */
import { getEffectiveBackground } from "../ColorHelper";

export const RUN_SELECTOR = "mark, font, small, [style], [class*='has-']";
const BUTTONS = "a.wp-block-button__link, a[style*='background'], button, input";
const INLINE = /^(a|abbr|b|bdi|bdo|cite|code|data|dfn|em|font|i|kbd|label|mark|q|s|samp|small|span|strong|sub|sup|time|u|var)$/i;

/** The elements inside `root` that may look different from the text around them. */
export const styledRuns = (root) =>
  [...root.querySelectorAll(RUN_SELECTOR)].filter(
    (el) => INLINE.test(el.tagName) && el.textContent.trim() && !el.closest(BUTTONS),
  );

/** A size the author set on this element itself. */
const hasOwnSize = (el) =>
  !!el.style.fontSize || el.matches("small, font[size]") || /(^|\s)has-[\w-]+-font-size(\s|$)/.test(el.getAttribute("class") || "");

/** How `el` looks next to `base`, the element that holds the whole text. */
export const measureRun = (el, base, index) => {
  const view = el.ownerDocument.defaultView;
  const look = (node) => {
    const style = view.getComputedStyle(node);
    return {
      color: style.color,
      background: getEffectiveBackground(node),
      fontSize: parseFloat(style.fontSize),
      fontWeight: parseInt(style.fontWeight, 10),
    };
  };
  return { index, text: el.textContent.trim(), ownSize: hasOwnSize(el), ...look(el), base: look(base) };
};

/** Writes a new color or size on one run, dropping what would override it. */
export const restyleRun = (el, { color, fontSize }, setStyle) => {
  const without = (pattern) => {
    [...el.classList].filter((name) => pattern.test(name)).forEach((name) => el.classList.remove(name));
    if (!el.getAttribute("class")) el.removeAttribute("class");
  };
  if (color) {
    without(/^has-(?!inline-color$)(?!.*(background|font-size)).*color$/);
    el.removeAttribute("color");
    setStyle(el, "color", color);
  }
  if (fontSize) {
    without(/^has-.*-font-size$/);
    el.removeAttribute("size");
    setStyle(el, "font-size", fontSize);
  }
};

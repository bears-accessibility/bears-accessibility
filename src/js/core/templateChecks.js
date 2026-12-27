/**
 * Detection logic of the site editor rules (1.6): plain values in, verdict
 * out. No React and no block objects here, so the same checks can later run
 * on content from other sources (and are unit tested on their own).
 */
import { isGenericAlt, normalizeWords } from "./genericWords";
import { GENERIC_LINK_TEXTS, normalizeLinkText } from "./links";
import { toPlainText } from "./text";

const URL_TEXT_RE = /^(https?:\/\/|www\.)\S+$/i;
const IMAGE_FILE_RE = /\.(png|jpe?g|gif|svg|webp|avif)$/i;

/**
 * Items of ONE menu: [{ label, url }].
 * @return {Array<null|"generic"|"url"|"duplicate">} same order as the items
 */
export const menuLinkProblems = (items) => {
  const targets = new Map();
  const clean = items.map(({ label, url }) => ({
    text: toPlainText(label).trim(),
    url: String(url || "").replace(/\/$/, ""),
  }));
  for (const { text, url } of clean) {
    const norm = normalizeLinkText(text);
    if (!norm || !url || url === "#") continue;
    if (!targets.has(norm)) targets.set(norm, new Set());
    targets.get(norm).add(url);
  }
  return clean.map(({ text }) => {
    // An item without a label is not shown on the page at all.
    if (!text) return null;
    const norm = normalizeLinkText(text);
    if (URL_TEXT_RE.test(text)) return "url";
    if (GENERIC_LINK_TEXTS.has(norm)) return "generic";
    return targets.get(norm)?.size > 1 ? "duplicate" : null;
  });
};

/**
 * WordPress uses the site title when the logo image has no alternative text,
 * so an empty one is only a problem when there is no site title either.
 */
export const logoAltProblem = ({ alt, siteName }) => {
  const text = String(alt || "").trim();
  if (!text) return String(siteName || "").trim() ? null : "missing";
  return isGenericAlt(text) || IMAGE_FILE_RE.test(text) ? "generic" : null;
};

/**
 * WordPress names the search field and button "Search" by default. The button
 * loses its name only when its text was deleted.
 */
export const searchButtonUnnamed = ({ buttonPosition, buttonText }) =>
  buttonPosition !== "no-button" &&
  buttonPosition !== "button-only" &&
  typeof buttonText !== "undefined" &&
  !toPlainText(buttonText).trim();

const VAGUE_SOCIAL = new Set(["link", "website", "here", "icon", "social", "url", "webseite", "weboldal", "honlap"]);

/** Without a label WordPress reads the service name; the generic icon has none to offer ("Link"). */
export const socialLinkProblem = ({ service, label, url }) => {
  if (!url) return null; // not shown on the page
  const text = String(label || "").trim();
  if (!text) return service === "chain" ? "generic" : null;
  const norm = normalizeWords(text);
  return VAGUE_SOCIAL.has(norm) || GENERIC_LINK_TEXTS.has(norm) ? "generic" : null;
};

/** Names of all menus on the page. @return {Array<null|"missing"|"duplicate">} */
export const menuNameProblems = (names) => {
  if (names.length < 2) return names.map(() => null);
  const seen = new Set();
  return names.map((name) => {
    const key = String(name || "").trim().toLowerCase();
    if (!key) return "missing";
    if (seen.has(key)) return "duplicate";
    seen.add(key);
    return null;
  });
};

/** WordPress already renders header / footer parts as <header> / <footer>, unless overridden. */
export const partAreaProblem = ({ area, tagName }) =>
  (area === "header" || area === "footer") && !!tagName && tagName !== area;

export const hasMainTag = (html) => /<main[\s>]/i.test(String(html || ""));

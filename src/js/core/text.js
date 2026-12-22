import { __, sprintf } from "@wordpress/i18n";
/**
 * Helpers for block rich text (string or RichTextData since WP 6.5).
 */

export const toHtml = (value) => {
  if (value === null || value === undefined) return "";
  if (typeof value === "string") return value;
  if (typeof value.toHTMLString === "function") return value.toHTMLString();
  return String(value);
};

/**
 * HTML of a raw-HTML block (Custom HTML, Classic). Newer WordPress versions
 * keep `attributes.content` empty; the markup is then read from the
 * block's saved content (or, as a last resort, the parsed markup).
 */
export const rawBlockHtml = (block) => {
  const own = toHtml(block?.attributes?.content);
  if (own) return own;
  try {
    const saved = window.wp?.blocks?.getBlockContent?.(block);
    if (saved) return saved;
  } catch (e) {
    // fall through to the parsed markup
  }
  return block?.originalContent || "";
};

export const normalizeWs = (text) =>
  (text || "").replace(/[\s ]+/g, " ").trim();

let parser = null;
export const parseHtml = (html) => {
  parser = parser || new window.DOMParser();
  return parser.parseFromString(`<body>${html || ""}</body>`, "text/html")
    .body;
};

export const toPlainText = (value) =>
  normalizeWs(parseHtml(toHtml(value)).textContent);

/** Text in the quotation marks of the interface language (Hungarian: „…”). */
export const quote = (text) =>
  sprintf(
    /* translators: %s: quoted text */
    __("“%s”", "bears-accessibility"),
    text,
  );

export const truncate = (text, max) =>
  text.length > max ? `${text.slice(0, max - 1)}…` : text;

/** FNV-1a 32 bit – stable content fingerprint for caching / staleness. */
export const hash = (input) => {
  const str = typeof input === "string" ? input : JSON.stringify(input);
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(36);
};

/** Rich-text attributes of a block that may contain links / foreign text. */
export const RICH_TEXT_ATTRIBUTES = [
  "content",
  "caption",
  "citation",
  "value",
  "summary",
  "text",
];

/**
 * Lists every rich text location of a block as { path, html }.
 * path is an attribute path usable with setAtPath (e.g. ["body",0,"cells",1,"content"]).
 */
export const getRichTextLocations = (block) => {
  const out = [];
  const attrs = block?.attributes || {};
  for (const key of RICH_TEXT_ATTRIBUTES) {
    if (attrs[key] === undefined || attrs[key] === null) continue;
    if (block.name === "core/button" && key === "text") continue; // handled separately
    const html = toHtml(attrs[key]);
    if (html) out.push({ path: [key], html });
  }
  // Custom HTML: newer WordPress versions keep `content` out of the attributes.
  if (block.name === "core/html" && (attrs.content === undefined || attrs.content === null)) {
    const html = rawBlockHtml(block);
    if (html) out.push({ path: ["content"], html });
  }
  if (block.name === "core/table") {
    for (const section of ["head", "body", "foot"]) {
      (attrs[section] || []).forEach((row, r) =>
        (row.cells || []).forEach((cell, c) => {
          const html = toHtml(cell.content);
          if (html) out.push({ path: [section, r, "cells", c, "content"], html });
        }),
      );
    }
  }
  return out;
};

/** Immutable set: returns the partial attributes object for updateBlockAttributes. */
export const setAtPath = (attributes, path, value) => {
  const [head, ...rest] = path;
  if (!rest.length) return { [head]: value };
  const clone = (v) => (Array.isArray(v) ? [...v] : { ...v });
  const root = clone(attributes[head]);
  let cursor = root;
  for (let i = 0; i < rest.length - 1; i++) {
    cursor[rest[i]] = clone(cursor[rest[i]]);
    cursor = cursor[rest[i]];
  }
  cursor[rest[rest.length - 1]] = value;
  return { [head]: root };
};

/**
 * The inside of a rich-text value that is only wrapped in a language span
 * (<span lang="xx">…</span>, e.g. after "Mark the content as …"), so checks
 * that look at the shape of the HTML (bold only, list lines) still work.
 */
export const unwrapLang = (html) => {
  const m = String(html || "").trim().match(/^<span\s+lang="[^"]*"(?:\s+class="bears-lang")?>([\s\S]*)<\/span>$/i);
  return m && !/<span\b/i.test(m[1]) ? m[1] : String(html || "");
};

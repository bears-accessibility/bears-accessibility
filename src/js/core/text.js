import { __, sprintf } from "@wordpress/i18n";
/**
 * Helpers for block rich text (string or RichTextData since WP 6.5).
 */

/*
 * A scan reads the same text in many rules, and it runs again after every
 * edit. The results below depend only on their input, so they are kept.
 */
const CACHE_LIMIT = 4000;
const remember = (cache, key, value) => {
  if (cache.size >= CACHE_LIMIT) cache.clear();
  cache.set(key, value);
  return value;
};

// A RichTextData value never changes: an edit makes a new one.
const richTextHtml = new WeakMap();

export const toHtml = (value) => {
  if (value === null || value === undefined) return "";
  if (typeof value === "string") return value;
  if (typeof value.toHTMLString !== "function") return String(value);
  let html = richTextHtml.get(value);
  if (html === undefined) {
    html = value.toHTMLString();
    richTextHtml.set(value, html);
  }
  return html;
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
const parsed = new Map();
const plainTexts = new Map();

/** A fresh copy on each call: callers may change what they get. */
export const parseHtml = (html) => {
  const key = html || "";
  let body = parsed.get(key);
  if (!body) {
    parser = parser || new window.DOMParser();
    body = remember(parsed, key, parser.parseFromString(`<body>${key}</body>`, "text/html").body);
  }
  return body.cloneNode(true);
};

/** The visible text; a line break counts as a space. */
export const toPlainText = (value) => {
  const html = toHtml(value);
  let text = plainTexts.get(html);
  if (text === undefined) {
    const body = parseHtml(html);
    body.querySelectorAll("br").forEach((br) => br.replaceWith(" "));
    text = remember(plainTexts, html, normalizeWs(body.textContent));
  }
  return text;
};

/** A footnote number made by WordPress: not a link the author wrote. */
export const isFootnoteRef = (a) => !!a.closest("sup[data-fn]");

const textNodes = (root) => {
  const walker = root.ownerDocument.createTreeWalker(root, 4 /* NodeFilter.SHOW_TEXT */);
  const nodes = [];
  while (walker.nextNode()) {
    if (walker.currentNode.nodeValue.trim()) nodes.push(walker.currentNode);
  }
  return nodes;
};

const FORMATTING = "strong, b, em, i, u, mark, s, del, small, span, code, sub, sup, font, abbr, cite";
const HOLDS_CONTENT = "img, br, svg, video, audio, iframe, input, picture";

/**
 * Replaces the words inside `el` and keeps what is around and beside them:
 * bold or language markup that covers all of them, and images.
 * False if there are no words to replace.
 */
export const setInnerText = (el, text) => {
  const nodes = textNodes(el);
  if (!nodes.length) return false;
  let holder = nodes[0].parentNode;
  while (holder !== el && !nodes.every((node) => holder.contains(node))) holder = holder.parentNode;
  const lead = /^\s*/.exec(nodes[0].nodeValue)[0];
  const trail = /\s*$/.exec(nodes[nodes.length - 1].nodeValue)[0];
  let place = nodes[0];
  while (place.parentNode !== holder) place = place.parentNode;
  holder.insertBefore(el.ownerDocument.createTextNode(`${lead}${text}${trail}`), place);
  nodes.forEach((node) => node.remove());
  // Formatting that held only the old words.
  [...holder.querySelectorAll(FORMATTING)].reverse().forEach((node) => {
    if (!node.textContent && !node.id && !node.querySelector(HOLDS_CONTENT)) node.remove();
  });
  return true;
};

/** Adds `suffix` after the last word inside `el`, in the same formatting. */
export const appendInnerText = (el, suffix) => {
  const nodes = textNodes(el);
  const last = nodes[nodes.length - 1];
  if (!last) return false;
  const trail = /\s*$/.exec(last.nodeValue)[0];
  last.nodeValue = `${last.nodeValue.slice(0, last.nodeValue.length - trail.length)}${suffix}${trail}`;
  return true;
};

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
  // Custom HTML and Classic are read element by element (see htmlSource.js).
  if (block?.name === "core/html" || block?.name === "core/freeform") return out;
  for (const key of RICH_TEXT_ATTRIBUTES) {
    if (attrs[key] === undefined || attrs[key] === null) continue;
    if (block.name === "core/button" && key === "text") continue; // handled separately
    const html = toHtml(attrs[key]);
    if (html) out.push({ path: [key], html });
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

/** Marked in the HTML as a picture that says nothing. */
export const isDecorativeImg = (img) =>
  /^(presentation|none)$/.test(img.getAttribute("role") || "") || img.getAttribute("aria-hidden") === "true";

/**
 * Data-model edits used by fix components. Each returns the partial attribute
 * object for updateBlockAttributes(), or null if the edit cannot be applied
 * (content changed meanwhile, text spans several elements, etc.).
 */
import { appendInnerText, getRichTextLocations, parseHtml, setAtPath, setInnerText, toHtml, toPlainText } from "./text";
import { textFields } from "./textFields";
import { syncedRefOf } from "./synced";

const getAtPath = (attributes, path) =>
  path.reduce((v, key) => (v === undefined || v === null ? v : v[key]), attributes);

const innerHtml = (html, change) => {
  const body = parseHtml(html);
  change(body);
  return body.innerHTML;
};

/** A link that shows only a picture gets its name from the picture's alt text. */
const nameImage = (a, name) => {
  const img = a.querySelector("img");
  if (img) img.setAttribute("alt", name);
  else a.textContent = name;
};

/** Replace the visible text of the n-th link inside a rich-text attribute. */
export const replaceLinkText = (block, link, newText) => {
  if (link.kind === "button" || link.kind === "file") {
    const key = link.path[0];
    const html = toHtml(block.attributes?.[key]);
    return { [key]: innerHtml(html, (body) => setInnerText(body, newText) || (body.textContent = newText)) };
  }

  const html = toHtml(getAtPath(block.attributes, link.path));
  const body = parseHtml(html);
  const a = body.querySelectorAll("a")[link.index];
  if (!a) return null;
  if (!setInnerText(a, newText)) nameImage(a, newText);
  return setAtPath(block.attributes, link.path, body.innerHTML);
};

/** Append a short note to a link text, e.g. " (PDF)" or " (opens in a new tab)". */
export const appendToLinkText = (block, link, suffix) => {
  if (link.kind === "button" || link.kind === "file") {
    const key = link.path[0];
    const html = toHtml(block.attributes?.[key]);
    return { [key]: innerHtml(html, (body) => appendInnerText(body, suffix) || body.append(suffix)) };
  }
  const html = toHtml(getAtPath(block.attributes, link.path));
  const body = parseHtml(html);
  const a = body.querySelectorAll("a")[link.index];
  if (!a) return null;
  if (!appendInnerText(a, suffix)) {
    const img = a.querySelector("img");
    nameImage(a, `${img?.getAttribute("alt") || ""}${suffix}`.trim());
  }
  return setAtPath(block.attributes, link.path, body.innerHTML);
};

/**
 * Wrap the first occurrence of `text` (whitespace-insensitive) inside the
 * rich text at `path` with <span lang="xx" class="bears-lang">.
 */
export const wrapLanguage = (block, path, text, lang) => {
  const html = toHtml(getAtPath(block.attributes, path));
  const body = parseHtml(html);

  // Build a whitespace-collapsed view of the text with a map back to DOM positions.
  const walker = body.ownerDocument.createTreeWalker(body, 4 /* SHOW_TEXT */);
  let flat = "";
  const map = []; // flat index -> [node, offset]
  let lastWasSpace = true;
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const value = node.nodeValue;
    for (let i = 0; i < value.length; i++) {
      const isSpace = /[\s ]/.test(value[i]);
      if (isSpace && lastWasSpace) continue;
      flat += isSpace ? " " : value[i];
      map.push([node, i]);
      lastWasSpace = isSpace;
    }
  }

  const needle = text.replace(/[\s ]+/g, " ").trim();
  const start = flat.indexOf(needle);
  if (start < 0) return null;
  const end = start + needle.length - 1;

  const [startNode, startOffset] = map[start];
  const [endNode, endOffset] = map[end];

  // Already marked?
  if (startNode.parentElement?.closest?.("[lang]")) return null;

  const range = body.ownerDocument.createRange();
  range.setStart(startNode, startOffset);
  range.setEnd(endNode, endOffset + 1);

  // Expand to whole formatting elements when the passage starts/ends at their
  // edge, so no empty <em></em> shells are left behind by extractContents().
  let node = startNode;
  if (startOffset === 0) {
    while (node.parentNode !== body && node.parentNode.firstChild === node) node = node.parentNode;
    if (node !== startNode) range.setStartBefore(node);
  }
  node = endNode;
  if (endOffset + 1 === endNode.nodeValue.length) {
    while (node.parentNode !== body && node.parentNode.lastChild === node) node = node.parentNode;
    if (node !== endNode) range.setEndAfter(node);
  }

  const span = body.ownerDocument.createElement("span");
  span.setAttribute("lang", lang);
  span.className = "bears-lang";
  span.appendChild(range.extractContents());
  range.insertNode(span);

  return setAtPath(block.attributes, path, body.innerHTML);
};

/** The whole text of a rich-text value is inside one element with this language. */
const wholeIn = (html, lang) => {
  const body = parseHtml(html);
  const kids = [...body.childNodes].filter((n) => n.nodeType !== 3 || n.nodeValue.trim());
  return (
    kids.length === 1 &&
    kids[0].nodeType === 1 &&
    (kids[0].getAttribute("lang") || "").toLowerCase().split("-")[0] === lang.toLowerCase().split("-")[0]
  );
};

/**
 * Marks all text of the given blocks as one language (WCAG 3.1.1 / 3.1.2):
 * every rich-text value is wrapped in <span lang>. Used when a single post is
 * in another language than the site; screen readers then pronounce it right.
 * Returns [{ clientId, attributes }] for the blocks that change.
 */
export const markAllLanguage = (blocks, lang) => {
  const out = [];
  for (const block of blocks) {
    if (syncedRefOf(block)) continue; // changed in the pattern itself
    let attrs = null;
    for (const { path, html } of textFields(block)) {
      if (!toPlainText(html).trim() || wholeIn(html, lang)) continue;
      attrs = {
        ...(attrs || {}),
        ...setAtPath({ ...block.attributes, ...(attrs || {}) }, path, `<span lang="${lang}" class="bears-lang">${html}</span>`),
      };
    }
    if (attrs) out.push({ clientId: block.clientId, attributes: attrs });
  }
  return out;
};

/** Is every text of these blocks already marked with this language? */
export const allMarkedAs = (blocks, lang) => {
  let any = false;
  for (const block of blocks) {
    if (syncedRefOf(block)) continue;
    for (const { html } of textFields(block)) {
      if (!toPlainText(html).trim()) continue;
      any = true;
      if (!wholeIn(html, lang)) return false;
    }
  }
  return any;
};

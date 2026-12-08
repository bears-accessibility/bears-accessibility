/**
 * Data-model edits used by fix components. Each returns the partial attribute
 * object for updateBlockAttributes(), or null if the edit cannot be applied
 * (content changed meanwhile, text spans several elements, etc.).
 */
import { escapeHTML } from "@wordpress/escape-html";
import { parseHtml, setAtPath, toHtml } from "./text";

const getAtPath = (attributes, path) =>
  path.reduce((v, key) => (v === undefined || v === null ? v : v[key]), attributes);

/** Replace the visible text of the n-th link inside a rich-text attribute. */
export const replaceLinkText = (block, link, newText) => {
  if (link.kind === "button") return { text: escapeHTML(newText) };

  const html = toHtml(getAtPath(block.attributes, link.path));
  const body = parseHtml(html);
  const a = body.querySelectorAll("a")[link.index];
  if (!a) return null;
  a.textContent = newText;
  return setAtPath(block.attributes, link.path, body.innerHTML);
};

/** Append a short note to a link text, e.g. " (PDF)" or " (opens in a new tab)". */
export const appendToLinkText = (block, link, suffix) =>
  replaceLinkText(block, link, `${link.text}${suffix}`);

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

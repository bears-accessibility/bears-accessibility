/**
 * Document context shared by all rules in one scan (built once per scan,
 * not per rule): flat block order, parents, nearest headings, plain texts.
 */
import { childrenOf } from "./editorContext";
import { getRichTextLocations, toHtml, toPlainText, truncate } from "./text";

const TEXT_BLOCKS = new Set([
  "core/paragraph",
  "core/heading",
  "core/list-item",
  "core/quote",
  "core/pullquote",
  "core/verse",
  "core/details",
  "core/button",
]);

export const blockPlainText = (block) => {
  if (!block) return "";
  if (block.name === "core/button") return toPlainText(block.attributes?.text);
  if (block.name === "core/accordion-heading") return toPlainText(block.attributes?.title);
  if (block.name === "core/tab-panel") return toPlainText(block.attributes?.label);
  return getRichTextLocations(block)
    .map((l) => toPlainText(l.html))
    .filter(Boolean)
    .join(" ");
};

/**
 * @param {Array} allBlocks Flat, document-ordered block list (SideBar's getAllBlocks).
 */
export const buildDocumentContext = (allBlocks, { postTitle = "" } = {}) => {
  const order = new Map();
  const parentOf = new Map();
  const texts = new Map();

  allBlocks.forEach((block, i) => {
    order.set(block.clientId, i);
    childrenOf(block).forEach((child) =>
      parentOf.set(child.clientId, block),
    );
  });

  const textOf = (block) => {
    if (!texts.has(block.clientId)) texts.set(block.clientId, blockPlainText(block));
    return texts.get(block.clientId);
  };

  /** Text of neighboring text blocks (skips containers / media). */
  const surroundingText = (block, { maxChars = 600 } = {}) => {
    const i = order.get(block.clientId);
    const collect = (step) => {
      let out = "";
      for (let j = i + step; j >= 0 && j < allBlocks.length; j += step) {
        const b = allBlocks[j];
        if (!TEXT_BLOCKS.has(b.name)) continue;
        const t = textOf(b);
        if (!t) continue;
        out = step < 0 ? `${t} ${out}` : `${out} ${t}`;
        if (out.length >= maxChars) break;
      }
      out = out.trim();
      return step < 0 ? out.slice(-maxChars) : truncate(out, maxChars);
    };
    return { before: collect(-1), after: collect(1) };
  };

  const nearestHeading = (block) => {
    for (let j = order.get(block.clientId) - 1; j >= 0; j--) {
      if (allBlocks[j].name === "core/heading") return textOf(allBlocks[j]);
    }
    return "";
  };

  /** The heading before a block, as { level, text }, or null. */
  const previousHeading = (block) => {
    for (let j = order.get(block.clientId) - 1; j >= 0; j--) {
      const b = allBlocks[j];
      if (b.name === "core/heading") return { level: b.attributes?.level || 2, text: textOf(b) };
    }
    return null;
  };

  /** Content below a heading until the next heading. */
  const sectionExcerpt = (heading, maxChars = 500) => {
    let out = "";
    for (let j = order.get(heading.clientId) + 1; j < allBlocks.length; j++) {
      const b = allBlocks[j];
      if (b.name === "core/heading") break;
      const t = textOf(b);
      if (t) out += ` ${t}`;
      if (out.length > maxChars) break;
    }
    return truncate(out.trim(), maxChars);
  };

  let docTextCache = null;
  const docText = (maxChars = 3000) => {
    docTextCache =
      docTextCache ?? allBlocks.map((b) => textOf(b)).filter(Boolean).join(" ").slice(0, 3000);
    return docTextCache.slice(0, maxChars);
  };

  return {
    allBlocks,
    docText,
    postTitle,
    parentOf: (block) => parentOf.get(block.clientId) || null,
    textOf,
    surroundingText,
    nearestHeading,
    previousHeading,
    sectionExcerpt,
    htmlOf: (block, attr = "content") => toHtml(block.attributes?.[attr]),
  };
};

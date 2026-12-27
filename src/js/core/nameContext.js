/**
 * The words around a block that has to be named: their language is the one
 * the new name should be written in.
 */
import { elementLanguage } from "./language";
import { toPlainText } from "./text";

const textsOf = (doc, blocks, skip) =>
  blocks
    .filter((b) => b !== skip)
    .map((b) => toPlainText(b.attributes?.label || "").trim() || toPlainText(doc.textOf(b) || "").trim())
    .filter(Boolean);

const isInside = (doc, block, area) => {
  for (let p = doc.parentOf(block); p; p = doc.parentOf(p)) if (p === area) return true;
  return false;
};

/** Texts of the closest area around the block that has at least three. */
export const surroundingWords = (doc, block) => {
  let found = [];
  for (let area = doc.parentOf(block); area && found.length < 3; area = doc.parentOf(area)) {
    found = textsOf(doc, doc.allBlocks.filter((b) => isInside(doc, b, area)), block);
  }
  if (found.length < 3) found = textsOf(doc, doc.allBlocks, block);
  return found.slice(0, 30);
};

/** A language set on the block itself overrules the surroundings. */
export const nameLanguage = ({ doc, block, iframeBody, words, fallback }) => {
  const own = elementLanguage(iframeBody?.querySelector(`[data-block="${block.clientId}"]`));
  return own ? { lang: own, context: [] } : { lang: fallback, context: words || surroundingWords(doc, block) };
};

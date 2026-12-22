/**
 * Image of text → real text on the page (WCAG 1.4.5).
 *
 * Turns the AI's text_structure ({ title, kind, rows, lines }) into block
 * specs: a table with a header row (title as caption), a list or paragraphs.
 * Pure: returns { name, attributes, innerBlocks } objects; the caller turns
 * them into blocks with createBlock().
 */
import { escapeHTML } from "@wordpress/escape-html";

const para = (text, strong = false) => ({
  name: "core/paragraph",
  attributes: { content: strong ? `<strong>${escapeHTML(text)}</strong>` : escapeHTML(text) },
  innerBlocks: [],
});

export const textBlockSpecs = (structure) => {
  if (!structure) return [];
  const { title = "", kind, rows = [], lines = [], intro = [], outro = [] } = structure;
  const out = [];

  if (kind === "table" && rows.length >= 2) {
    const [header, ...body] = rows;
    intro.forEach((l) => out.push(para(l)));
    out.push({
      name: "core/table",
      attributes: {
        hasFixedLayout: false,
        caption: escapeHTML(title),
        head: [{ cells: header.map((c) => ({ content: escapeHTML(c), tag: "th", scope: "col" })) }],
        body: body.map((r) => ({ cells: r.map((c) => ({ content: escapeHTML(c), tag: "td" })) })),
      },
      innerBlocks: [],
    });
    lines.forEach((l) => out.push(para(l)));
    outro.forEach((l) => out.push(para(l)));
    return out;
  }

  if (title) out.push(para(title, true));
  intro.forEach((l) => out.push(para(l)));
  if (kind === "list") {
    out.push({
      name: "core/list",
      attributes: {},
      innerBlocks: lines.map((l) => ({ name: "core/list-item", attributes: { content: escapeHTML(l) }, innerBlocks: [] })),
    });
  } else {
    lines.forEach((l) => out.push(para(l)));
  }
  outro.forEach((l) => out.push(para(l)));
  return out;
};

/** Plain text of the structure, to check what "alt only" would have to hold. */
export const structureText = (structure) =>
  structure
    ? [structure.title, ...(structure.intro || []), ...(structure.rows || []).map((r) => r.join(" ")), ...(structure.lines || []), ...(structure.outro || [])]
        .filter(Boolean)
        .join(" ")
    : "";

/** The structure as display lines: title, one line per table row, list/paragraph lines. */
export const structureLines = (structure) =>
  structure
    ? [structure.title, ...(structure.intro || []), ...(structure.rows || []).map((r) => r.join(" · ")), ...(structure.lines || []), ...(structure.outro || [])].filter(Boolean)
    : [];

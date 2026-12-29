/**
 * What the AI read (on an image or in a PDF) → block specs: headings,
 * paragraphs, lists, tables with a header row. Pure: returns { name,
 * attributes, innerBlocks } objects; core/toBlock.js makes blocks of them.
 */
import { escapeHTML } from "@wordpress/escape-html";

const para = (text, strong = false) => ({
  name: "core/paragraph",
  attributes: { content: strong ? `<strong>${escapeHTML(text)}</strong>` : escapeHTML(text) },
  innerBlocks: [],
});

const list = (items, content = escapeHTML) => ({
  name: "core/list",
  attributes: {},
  innerBlocks: items.map((l) => ({ name: "core/list-item", attributes: { content: content(l) }, innerBlocks: [] })),
});

const table = (rows, caption = "", content = escapeHTML) => {
  const [header, ...body] = rows;
  return {
    name: "core/table",
    attributes: {
      hasFixedLayout: false,
      caption: escapeHTML(caption),
      head: [{ cells: header.map((c) => ({ content: content(c), tag: "th", scope: "col" })) }],
      body: body.map((r) => ({ cells: r.map((c) => ({ content: content(c), tag: "td" })) })),
    },
    innerBlocks: [],
  };
};

/** Text with [name](address) links → safe HTML. */
export const linkedHtml = (text) =>
  String(text || "")
    .split(/(\[[^\]\n]+\]\((?:https?:\/\/|mailto:)[^)\s]+\))/)
    .map((part) => {
      const m = /^\[([^\]\n]+)\]\(((?:https?:\/\/|mailto:)[^)\s]+)\)$/.exec(part);
      return m ? `<a href="${escapeHTML(m[2])}">${escapeHTML(m[1])}</a>` : escapeHTML(part);
    })
    .join("");

/**
 * Parts of a document, in order: { type: heading|paragraph|list|table, text,
 * level, items, rows }. `level`: the heading level under which they are put;
 * the document's level 2 headings become one level below it.
 */
export const sectionSpecs = (sections = [], level = 1) =>
  sections.flatMap((part) => {
    if (part.type === "heading") {
      const own = Math.min(6, Math.max(2, level + 1 + ((part.level || 2) - 2)));
      return [{ name: "core/heading", attributes: { level: own, content: escapeHTML(part.text) }, innerBlocks: [] }];
    }
    if (part.type === "list") return [list(part.items || [], linkedHtml)];
    if (part.type === "table" && part.rows?.length >= 2) return [table(part.rows, "", linkedHtml)];
    if (part.type === "table") return (part.rows || []).map((r) => ({ ...para(""), attributes: { content: linkedHtml(r.join(" · ")) } }));
    return [{ ...para(""), attributes: { content: linkedHtml(part.text) } }];
  });

export const sectionLines = (sections = []) =>
  sections.flatMap((part) => {
    if (part.type === "list") return part.items.map((i) => `• ${i}`);
    if (part.type === "table") return part.rows.map((r) => r.join(" · "));
    return [part.text];
  });

export const textBlockSpecs = (structure) => {
  if (!structure) return [];
  const { title = "", kind, rows = [], lines = [], intro = [], outro = [] } = structure;
  const out = [];

  if (kind === "table" && rows.length >= 2) {
    intro.forEach((l) => out.push(para(l)));
    out.push(table(rows, title));
    lines.forEach((l) => out.push(para(l)));
    outro.forEach((l) => out.push(para(l)));
    return out;
  }

  if (title) out.push(para(title, true));
  intro.forEach((l) => out.push(para(l)));
  if (kind === "list") {
    out.push(list(lines));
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

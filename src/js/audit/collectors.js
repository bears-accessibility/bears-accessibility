/**
 * Build the payloads of the batch AI audits. Each collector returns
 * { items, hashes } where `items` go to the server (one request per audit)
 * and `hashes` (id -> content hash) are kept to detect stale results.
 *
 * Cost control lives here: only candidates are sent, never the whole page.
 */
import { buildLinkTextIndex, classifyLink, extractLinks } from "../core/links";
import { contentLanguage, findForeignSegments } from "../core/language";
import { getRichTextLocations, hash, normalizeWs, parseHtml, toHtml, toPlainText, unwrapLang } from "../core/text";
import { needsHeader } from "../core/table";
import { markedContext } from "../core/linkfix";

/* ---------- R2: links ---------- */

const AI_LINK_HINTS = new Set(["empty", "url", "generic", "duplicate", "short"]);

export const collectLinkItems = (doc) => {
  const links = doc.allBlocks.flatMap(extractLinks);
  const textIndex = buildLinkTextIndex(links);
  const items = [];
  const hashes = {};

  for (const link of links) {
    const c = classifyLink(link, textIndex);
    if (!c || !AI_LINK_HINTS.has(c.hint)) continue;
    const block = doc.allBlocks.find((b) => b.clientId === link.clientId);
    items.push({
      id: link.id,
      text: link.text,
      href: link.href,
      title: link.title,
      aria_label: link.aria_label,
      sentence: link.kind === "button" ? link.sentence : markedContext(link),
      heading: block ? doc.nearestHeading(block) : "",
      hint: c.hint,
    });
    hashes[link.id] = link.hash;
  }
  // Menu items are links too, but their text is a block attribute.
  for (const item of menuItems(doc)) {
    items.push(item.request);
    hashes[item.request.id] = item.hash;
  }
  return { items, hashes };
};

export const menuItemId = (block) => `${block.clientId}|nav`;
export const menuItemHash = (block) =>
  hash([toPlainText(block.attributes?.label).trim(), block.attributes?.url || "", "menu"]);

const menuItems = (doc) =>
  doc.allBlocks
    .filter((b) => b.name === "core/navigation-link" || b.name === "core/navigation-submenu")
    .map((block) => {
      const text = toPlainText(block.attributes?.label).trim();
      return {
        hash: menuItemHash(block),
        request: {
          id: menuItemId(block),
          text,
          href: block.attributes?.url || "",
          sentence: `[[${text}]]`,
          heading: "",
          hint: "menu",
        },
      };
    })
    .filter((item) => item.request.text);

/* ---------- R3: headings + paragraphs that look like headings ---------- */

/**
 * Freshness key of a heading verdict: the heading TEXT only. Fixing another
 * card (a level change, a heading turned into a paragraph) changes the outline
 * or the section, and must not silently drop a still valid verdict such as
 * "“Other” is too vague". "Check again" refreshes the suggestion if wanted.
 */
export const headingHash = (doc, block) => hash([doc.textOf(block)]);

/** Local heuristic for "possible heading" (Equalize Digital: possible_heading). */
export const looksLikeHeading = (block, doc) => {
  if (block.name !== "core/paragraph") return false;
  const text = doc.textOf(block);
  if (!text || text.length > 90 || /[.,;:!?]$/.test(text)) return false;
  const html = unwrapLang(toHtml(block.attributes?.content)).trim();
  const boldOnly = /^<(strong|b)>[\s\S]*<\/\1>$/i.test(html);
  const big =
    ["large", "x-large", "xx-large", "huge"].includes(block.attributes?.fontSize) ||
    parseFloat(block.attributes?.style?.typography?.fontSize) >= 24;
  return boldOnly || big;
};

export const collectHeadingItems = (doc) => {
  const items = [];
  const hashes = {};
  for (const block of doc.allBlocks) {
    const isHeading = block.name === "core/heading";
    if (!isHeading && !looksLikeHeading(block, doc)) continue;
    const text = doc.textOf(block);
    if (!text) continue; // empty headings: deterministic rule
    items.push({
      id: block.clientId,
      kind: isHeading ? "heading" : "paragraph",
      level: isHeading ? block.attributes?.level : undefined,
      text,
      excerpt: doc.sectionExcerpt(block),
    });
    hashes[block.clientId] = headingHash(doc, block);
  }
  return { items, hashes };
};

/* ---------- R4: language of parts ---------- */

const LANGUAGE_BLOCKS = new Set([
  "core/paragraph", "core/heading", "core/list-item", "core/quote",
  "core/pullquote", "core/verse", "core/table", "core/image", "core/details",
]);

export const languageItemId = (block, path) => `${block.clientId}|${path.join(".")}`;

/**
 * @param {"candidates"|"deep"} mode  candidates: only blocks with local hints
 *                                     deep: every text block (evaluation mode)
 */
export const collectLanguageItems = (doc, mode = "candidates") => {
  const items = [];
  const hashes = {};
  const baseLang = contentLanguage(doc.docText());
  for (const block of doc.allBlocks) {
    if (!LANGUAGE_BLOCKS.has(block.name)) continue;
    for (const { path, html } of getRichTextLocations(block)) {
      const text = toPlainText(html);
      if (text.length < 20) continue;
      // Passages already inside an element with a lang attribute need no AI check.
      const marked = Array.from(parseHtml(html).querySelectorAll("[lang]")).map((el) =>
        normalizeWs(el.textContent),
      );
      const hints = findForeignSegments(text, baseLang).filter(
        (h) => !marked.some((m) => m.includes(normalizeWs(h.text))),
      );
      if (mode === "candidates" && !hints.length) continue;
      const id = languageItemId(block, path);
      items.push({ id, text, hints });
      hashes[id] = hash(text);
      if (items.length >= 60) return { items, hashes };
    }
  }
  return { items, hashes };
};

/* ---------- R5: tables without header ---------- */

export const tableHash = (block) => hash(block.attributes?.body || []);

export const collectTableItems = (doc) => {
  const items = [];
  const hashes = {};
  for (const block of doc.allBlocks) {
    if (block.name !== "core/table" || !needsHeader(block.attributes)) continue;
    const rows = (block.attributes?.body || [])
      .slice(0, 5)
      .map((row) => (row.cells || []).map((cell) => toPlainText(cell.content)));
    if (!rows.length) continue;
    items.push({ id: block.clientId, caption: toPlainText(block.attributes?.caption), rows });
    hashes[block.clientId] = tableHash(block);
  }
  return { items, hashes };
};

/* ---------- registry used by the audit panel ---------- */

export const AUDITS = {
  links: { task: "audit-links", collect: collectLinkItems },
  headings: { task: "audit-headings", collect: collectHeadingItems },
  language: { task: "audit-language", collect: collectLanguageItems },
  tables: { task: "audit-tables", collect: collectTableItems },
};

export const auditPayload = (doc, items) => ({
  items,
  lang: contentLanguage(doc.docText()),
  post_title: doc.postTitle,
});

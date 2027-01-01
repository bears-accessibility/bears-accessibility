/**
 * Detection helpers of the 1.4 rules, kept free of React and WordPress
 * packages so they can be unit tested (src/js/__tests__/checks14.test.js).
 */
import { toPlainText } from "./text";
import { words } from "./readability";
import { GENERIC_TITLES, isRomanNumeral, KNOWN_ABBREVIATIONS, listLang, TRANSCRIPT_WORDS } from "./wordlists";

const MIN_WORDS = 350;
const MIN_BLOCKS = 5;
const AUDIO_EMBEDS = ["spotify", "soundcloud", "mixcloud", "reverbnation", "anchor", "podbean"];

export const bodyRows = (attrs) => attrs?.body || [];
const hasRowHeaders = (attrs) =>
  bodyRows(attrs).length > 0 && bodyRows(attrs).every((row) => row.cells?.[0]?.tag === "th");

/** Empty header cells as { section, row, col, kind: "column"|"row" }. */
export const emptyHeaderCells = (attrs) => {
  const out = [];
  (attrs?.head || []).forEach((row, r) =>
    (row.cells || []).forEach((cell, c) => {
      if (toPlainText(cell.content).trim()) return;
      if (c === 0 && hasRowHeaders(attrs)) return; // empty corner above the row headers
      out.push({ section: "head", row: r, col: c, kind: "column" });
    }),
  );
  bodyRows(attrs).forEach((row, r) => {
    const cell = row.cells?.[0];
    if (cell?.tag === "th" && !toPlainText(cell.content).trim()) {
      out.push({ section: "body", row: r, col: 0, kind: "row" });
    }
  });
  return out;
};

export const isGenericTitle = (title, lang) => {
  const t = String(title || "").trim().toLowerCase();
  if (!t) return false;
  const lists = new Set([...GENERIC_TITLES[listLang(lang)], ...GENERIC_TITLES.en]);
  return lists.has(t);
};

/**
 * Stretches of text between headings (nested blocks included, in document
 * order): [{ blocks: paragraphs, words, units, level }]. List items count as
 * text, but a heading can only be inserted before a paragraph.
 */
const insideDetails = (block, parentOf) => {
  for (let p = parentOf(block), i = 0; p && i < 20; p = parentOf(p), i++) if (p.name === "core/details") return true;
  return false;
};

/**
 * Level for a heading inserted into a stretch: under the page title or an H2
 * a subheading (H2 / H3); under an H3 or deeper a sibling of that heading,
 * because the text after a subheading is usually split into more parts of
 * the same rank, not into sub-sub-parts.
 */
export const insertedHeadingLevel = (stretchLevel) =>
  stretchLevel <= 2 ? Math.max(2, stretchLevel + 1) : Math.min(6, stretchLevel);

export const textStretches = (allBlocks, parentOf, textOf) => {
  const stretches = [];
  let current = { blocks: [], words: 0, units: 0, level: 1 };
  for (const block of allBlocks) {
    if (block.name === "core/heading") {
      stretches.push(current);
      current = { blocks: [], words: 0, units: 0, level: block.attributes?.level || 2 };
      continue;
    }
    // In a template, WordPress puts other content here: the text before and
    // after it is not one running stretch.
    if (["core/post-content", "core/query", "core/template-part"].includes(block.name)) {
      stretches.push(current);
      current = { blocks: [], words: 0, units: 0, level: current.level };
      continue;
    }
    if (block.name !== "core/paragraph" && block.name !== "core/list-item") continue;
    // A collapsible section (e.g. a Transcript) is not running text: it does
    // not count, and no heading goes inside it.
    if (insideDetails(block, parentOf)) continue;
    const n = words(textOf(block)).length;
    if (!n) continue;
    current.words += n;
    current.units += 1;
    if (block.name === "core/paragraph" && parentOf(block)?.name !== "core/quote") current.blocks.push(block);
  }
  stretches.push(current);
  return stretches.filter((s) => s.words >= MIN_WORDS && s.units >= MIN_BLOCKS && s.blocks.length >= 2);
};

const TOKEN = /(?<![\p{L}\p{N}])(\p{Lu}[\p{Lu}\p{N}]{1,5})(?![\p{L}\p{N}])/gu;

/** Words in capitals next to each other. */
const CAPS_RUN = /(?<![\p{L}\p{N}])\p{Lu}[\p{Lu}\p{N}]*(?:\s+\p{Lu}[\p{Lu}\p{N}]*)+(?![\p{L}\p{N}])/gu;

/**
 * Where a text is in capitals for emphasis ("SPRING OPEN DAY"): three words or
 * more, or two of which one is long. Two short ones side by side can well be
 * abbreviations ("NHS BSA").
 */
const headlinesIn = (text) =>
  [...text.matchAll(CAPS_RUN)]
    .filter((m) => {
      const parts = m[0].split(/\s+/);
      return parts.length > 2 || parts.some((part) => part.length > 4);
    })
    .map((m) => [m.index, m.index + m[0].length]);

/**
 * A longer word in capitals that is also written normally ("GARDEN" and
 * "garden") is a word, not an abbreviation. Short ones are left alone: "WHO"
 * is not the word "who".
 */
export const isOrdinaryWord = (abbr, docText) =>
  abbr.length > 3 &&
  (String(docText || "").match(new RegExp(`(?<![\\p{L}\\p{N}])${abbr}(?![\\p{L}\\p{N}])`, "giu")) || []).some(
    (found) => found !== found.toUpperCase(),
  );

/** Candidate abbreviations of a text, in order of appearance. */
export const abbreviationsIn = (text) => {
  const out = [];
  const plain = String(text || "");
  // A text written all in capitals is shouting, not abbreviations.
  const letters = plain.replace(/[^\p{L}]/gu, "");
  if (letters.length > 20 && letters === letters.toUpperCase()) return out;
  const headlines = headlinesIn(plain);
  for (const m of plain.matchAll(TOKEN)) {
    const token = m[1];
    if (headlines.some(([from, to]) => m.index >= from && m.index < to)) continue;
    if (out.includes(token) || KNOWN_ABBREVIATIONS.has(token) || isRomanNumeral(token)) continue;
    if ((token.match(/\p{Lu}/gu) || []).length < 2) continue;
    out.push(token);
  }
  return out;
};

/** Is the abbreviation explained somewhere in the document text or HTML? */
export const isExplained = (abbr, docText, docHtml = "") => {
  const a = abbr.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  if (new RegExp(`<abbr[^>]*title=[^>]*>\\s*${a}\\s*</abbr>`, "i").test(docHtml)) return true;
  // "Full form (ABC)" – a word before the bracket is enough ("euro (EUR)")
  if (new RegExp(`\\p{L}{2,}\\s*\\(\\s*${a}\\s*\\)`, "u").test(docText)) return true;
  // "ABC (full form)" or "ABC – full form"
  if (new RegExp(`(?<![\\p{L}\\p{N}])${a}\\s*(?:\\(\\s*\\p{Ll}|[–—-]\\s+\\p{L}+\\s+\\p{L}+)`, "u").test(docText)) return true;
  return false;
};

/** The tracks of an audio playlist. */
export const playlistTracks = (block) =>
  block.name === "core/playlist" && block.attributes?.type !== "video"
    ? (block.innerBlocks || []).filter((b) => b.name === "core/playlist-track" && (b.attributes?.src || b.attributes?.id))
    : [];

export const isAudioBlock = (block) =>
  playlistTracks(block).length > 0 ||
  (block.name === "core/audio" && !!block.attributes?.src) ||
  (block.name === "core/embed" && AUDIO_EMBEDS.includes(block.attributes?.providerNameSlug));

export const mentionsTranscript = (text, lang) => {
  const t = String(text || "").toLowerCase();
  const lists = new Set([...TRANSCRIPT_WORDS[listLang(lang)], ...TRANSCRIPT_WORDS.en]);
  return [...lists].some((w) => t.includes(w));
};

/** A transcript section counts once it holds any text (short recordings have short transcripts). */
export const MIN_TRANSCRIPT_WORDS = 1;

/**
 * Is there a transcript next to the audio at allBlocks[index]?
 * Looks at the caption and the next few blocks (flat document order).
 * A "Transcript" section that is still empty does not count.
 *
 * @return {{state: "ok"|"empty"|"missing", section?: Object}}
 */
export const transcriptNear = (allBlocks, index, textOf, lang, caption = "") => {
  if (mentionsTranscript(caption, lang)) return { state: "ok" };
  const end = Math.min(allBlocks.length, index + 8);
  for (let j = index + 1; j < end; j++) {
    const b = allBlocks[j];
    const attrs = b.attributes || {};
    // What follows the next recording belongs to that one, not to this one.
    if (b.name === "core/video" || isAudioBlock(b)) break;
    if (b.name === "core/details" && mentionsTranscript(toPlainText(attrs.summary), lang)) {
      const inner = [];
      const walk = (blocks) => blocks.forEach((x) => { inner.push(textOf(x)); walk(x.innerBlocks || []); });
      walk(b.innerBlocks || []);
      return words(inner.join(" ")).length >= MIN_TRANSCRIPT_WORDS ? { state: "ok" } : { state: "empty", section: b };
    }
    if (b.name === "core/file" && mentionsTranscript(`${toPlainText(attrs.fileName)} ${attrs.href || ""}`, lang)) return { state: "ok" };
    if (mentionsTranscript(`${textOf(b)} ${attrs.content ? String(attrs.content) : ""}`, lang)) return { state: "ok" };
  }
  return { state: "missing" };
};

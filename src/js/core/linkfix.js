/**
 * R2 link fixes beyond "replace the link text".
 *
 * A generic link ("click here", "read more") is fixed in one of two ways:
 *   replace – write a new link text that describes the destination;
 *   relink  – the sentence ALREADY describes the destination: those words
 *             become the link and the generic text is removed.
 * Replacing when the sentence already names the destination duplicates it:
 *   "For booking details [click here]." → "For booking details [booking details]."
 * so `repeatsSentence()` warns about that, with or without AI.
 */
import { normalizeWs, parseHtml, setAtPath, toHtml } from "./text";

const getAtPath = (attributes, path) =>
  path.reduce((v, key) => (v === undefined || v === null ? v : v[key]), attributes);

const PUNCT_START = /^[.,;:!?…)\]]/;

/**
 * An empty <a> is announced as just "link" by screen readers. Remove empty
 * leftovers of the link being fixed (same href) – never other links of the author.
 */
const removeEmptyLinks = (body, href) =>
  body.querySelectorAll("a").forEach((el) => {
    if (el.getAttribute("href") === href && !el.textContent.trim() && !el.querySelector("img")) el.remove();
  });
const WORD_RE = /[\p{L}\p{N}]+/gu;

/** Text of the paragraph without the link: what a reader still sees after `relink`. */
export const textWithoutLink = (link) => {
  let before = link.before || "";
  const after = link.after || "";
  // "… idő. [Bővebben]" → "… idő."   "… részleteiért [kattints ide]." → "… részleteiért."
  if (/ $/.test(before) && (after === "" || PUNCT_START.test(after) || / /.test(after[0] || ""))) {
    before = before.replace(/ +$/, "");
  }
  // "Az árlistát itt találod: [URL]" → "Az árlistát itt találod." (the colon introduced the link)
  if (after.trim() === "" && /[:–—-]$/.test(before)) {
    before = `${before.replace(/\s*[:–—-]$/, "")}.`;
  }
  return normalizeWs(before + after);
};

/**
 * Does `newText` repeat what the sentence around the link already says?
 * True when the whole text, or most of its meaningful words, already occur
 * in the surrounding text.
 */
export const repeatsSentence = (link, newText) => {
  const outside = normalizeWs(`${link.before || ""} ${link.after || ""}`).toLowerCase();
  const candidate = normalizeWs(newText).toLowerCase();
  if (!candidate || !outside) return false;
  if (outside.includes(candidate)) return true;
  const words = (candidate.match(WORD_RE) || []).filter((w) => w.length >= 4);
  if (!words.length) return false;
  // Compare word stems, not whole words: suffixes and compounds hide repetition
  // in agglutinative languages ("részletek" ~ "részleteiért", "foglalási" ~ "időpontfoglalás").
  const repeated = words.filter((w) => outside.includes(stem(w))).length;
  return repeated / words.length >= 0.6;
};

/** Rough language-neutral stem: the first ~70 % of the word, at least 4 letters. */
export const stem = (word) => word.slice(0, Math.max(4, Math.ceil(word.length * 0.7)));

/** Keep previews short: the sentence(s) around the link, at most ~`max` chars. */
const clip = (before, after, max = 70) => [
  before.length > max ? `…${before.slice(-max).replace(/^\S*\s/, "")}` : before,
  after.length > max ? `${after.slice(0, max).replace(/\s\S*$/, "")}…` : after,
];

/** Preview of "replace": { before, link, after } plain-text parts. */
export const previewReplace = (link, newText) => {
  const [before, after] = clip(link.before || "", link.after || "");
  return { before, link: newText, after };
};

/** Preview of "relink": the anchor words become the link, the old text disappears. */
export const previewRelink = (link, anchor) => {
  const text = textWithoutLink(link);
  const i = text.indexOf(normalizeWs(anchor));
  if (i < 0) return null;
  const [before, after] = clip(text.slice(0, i), text.slice(i + normalizeWs(anchor).length));
  return { before, link: normalizeWs(anchor), after };
};

/** Is `anchor` usable: present in the text outside the link, not empty, not the link itself? */
export const canRelink = (link, anchor) =>
  link.kind !== "button" &&
  !!normalizeWs(anchor) &&
  normalizeWs(anchor).toLowerCase() !== normalizeWs(link.text).toLowerCase() &&
  textWithoutLink(link).includes(normalizeWs(anchor));

/**
 * Apply "relink" to the block: remove the n-th link (and the space before it
 * when punctuation or the end follows), then wrap the anchor words in a copy
 * of the original <a> (same href, target, rel…).
 * @return attributes for updateBlockAttributes(), or null.
 */
export const relinkWords = (block, link, anchor) => {
  if (!canRelink(link, anchor)) return null;
  const html = toHtml(getAtPath(block.attributes, link.path));
  const body = parseHtml(html);
  const doc = body.ownerDocument;
  const a = body.querySelectorAll("a")[link.index];
  if (!a) return null;

  // 1. Remove the generic link, tidying the whitespace it leaves behind.
  const shell = a.cloneNode(false);
  const prev = a.previousSibling;
  const next = a.nextSibling;
  const nextText = next?.nodeType === 3 ? next.nodeValue : "";
  if (prev?.nodeType === 3 && /[  ]$/.test(prev.nodeValue) && (!next || PUNCT_START.test(nextText) || /^[  ]/.test(nextText))) {
    prev.nodeValue = prev.nodeValue.replace(/[  ]+$/, "");
  }
  const atEnd = !a.nextSibling || (a.nextSibling.nodeType === 3 && !a.nextSibling.nodeValue.trim() && !a.nextSibling.nextSibling);
  a.remove();
  body.normalize();
  if (atEnd) {
    const last = body.lastChild;
    if (last?.nodeType === 3 && /[:–—-]\s*$/.test(last.nodeValue)) {
      last.nodeValue = `${last.nodeValue.replace(/\s*[:–—-]\s*$/, "")}.`;
    }
  }

  // 2. Find the anchor words (whitespace-insensitive) in text outside other links.
  const walker = doc.createTreeWalker(body, 4 /* SHOW_TEXT */);
  let flat = "";
  const map = [];
  let lastWasSpace = true;
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const inLink = !!node.parentElement?.closest?.("a");
    for (let i = 0; i < node.nodeValue.length; i++) {
      const isSpace = /[\s ]/.test(node.nodeValue[i]);
      if (isSpace && lastWasSpace) continue;
      flat += inLink ? "\u0000" : isSpace ? " " : node.nodeValue[i];
      map.push([node, i]);
      lastWasSpace = isSpace;
    }
  }
  const needle = normalizeWs(anchor);
  const start = flat.indexOf(needle);
  if (start < 0) return null;
  const [startNode, startOffset] = map[start];
  const [endNode, endOffset] = map[start + needle.length - 1];

  const range = doc.createRange();
  range.setStart(startNode, startOffset);
  range.setEnd(endNode, endOffset + 1);
  // Expand to whole formatting elements when the words fill them completely,
  // so the link wraps <strong>…</strong> instead of splitting it.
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
  shell.appendChild(range.extractContents());
  range.insertNode(shell);
  removeEmptyLinks(body, shell.getAttribute("href"));

  return setAtPath(block.attributes, link.path, body.innerHTML);
};

/** Paragraph text with the link marked as [[text]] – what the AI sees. */
export const markedContext = (link, max = 260) => {
  const before = link.before || "";
  const after = link.after || "";
  const b = before.length > max ? `…${before.slice(-max)}` : before;
  const a = after.length > max ? `${after.slice(0, max)}…` : after;
  return `${b}[[${link.text}]]${a}`;
};

/* ---------- rewrite: the AI rewrites the sentence that contains the link ---------- */

// A period after a digit is an ordinal or a date in many languages ("1.", "december 7."), not a sentence end.
const SENTENCE_END = /(?<!\d)[.!?…](?=\s|$)/g;
const ENUMERATOR = /^(\d+\.|[a-z]\)|[-–•*])\s+/i;

/** The original sentence that contains the link (plain text). */
const originalSentence = (link) => {
  const { start, end } = sentenceBounds(link);
  return `${(link.before || "").slice(start)}${link.text}${(link.after || "").slice(0, end)}`;
};

/** Keep a list number such as "1. " if the AI dropped it from the rewrite. */
const withEnumerator = (link, rewrite) => {
  const m = ENUMERATOR.exec(originalSentence(link));
  const text = normalizeWs(rewrite || "");
  return m && !text.startsWith(m[1]) ? `${m[0]}${text}` : text;
};

/**
 * Where the sentence containing the link starts (index in `before`) and ends
 * (exclusive index in `after`).
 */
export const sentenceBounds = (link) => {
  const before = link.before || "";
  const after = link.after || "";
  let start = 0;
  for (const m of before.matchAll(SENTENCE_END)) start = m.index + 1;
  while (/\s/.test(before[start] || "")) start++;
  SENTENCE_END.lastIndex = 0;
  const m = SENTENCE_END.exec(after);
  SENTENCE_END.lastIndex = 0;
  const end = m ? m.index + 1 : after.length;
  return { start, end };
};

/**
 * "x [[y]] z" → { pre: "x ", link: "y", post: " z" }, or null when unusable:
 * exactly one [[link]], on word boundaries, and the old link text (if given) gone.
 */
export const parseRewrite = (rewrite, oldText = "") => {
  const m = /^([^[\]]*)\[\[([^[\]]+)\]\]([^[\]]*)$/.exec(normalizeWs(rewrite || ""));
  if (!m) return null;
  if (/[\p{L}\p{N}]$/u.test(m[1]) || /^[\p{L}\p{N}]/u.test(m[3])) return null;
  const old = normalizeWs(oldText).toLowerCase();
  if (old && `${m[1]} ${m[2]} ${m[3]}`.toLowerCase().includes(old)) return null;
  return { pre: m[1], link: m[2].trim(), post: m[3] };
};

export const previewRewrite = (link, rewrite) => {
  const parts = parseRewrite(withEnumerator(link, rewrite), link.text);
  if (!parts) return null;
  const { start, end } = sentenceBounds(link);
  const [before, after] = clip(
    (link.before || "").slice(0, start) + parts.pre,
    parts.post + (link.after || "").slice(end),
  );
  return { before, link: parts.link, after };
};

/**
 * Replace the sentence that contains the link with the AI rewrite. Only when
 * that sentence holds no markup other than the link itself (so no bold text,
 * other links or language spans are lost); otherwise returns null and the
 * editor copies the sentence by hand.
 */
export const rewriteSentence = (block, link, rewrite) => {
  const parts = parseRewrite(withEnumerator(link, rewrite), link.text);
  if (!parts || link.kind === "button") return null;
  const html = toHtml(getAtPath(block.attributes, link.path));
  const body = parseHtml(html);
  const doc = body.ownerDocument;
  const a = body.querySelectorAll("a")[link.index];
  if (!a) return null;

  // Whitespace-collapsed text of the whole rich text, mapped back to DOM positions.
  const walker = doc.createTreeWalker(body, 4 /* SHOW_TEXT */);
  const map = [];
  let lastWasSpace = true;
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    for (let i = 0; i < node.nodeValue.length; i++) {
      const isSpace = /[\s ]/.test(node.nodeValue[i]);
      if (isSpace && lastWasSpace) continue;
      map.push([node, i]);
      lastWasSpace = isSpace;
    }
  }
  const { start, end } = sentenceBounds(link);
  const from = start;
  const to = (link.before || "").length + normalizeWs(link.text).length + end - 1;
  if (!map[from] || !map[to]) return null;

  const range = doc.createRange();
  range.setStart(map[from][0], map[from][1]);
  range.setEnd(map[to][0], map[to][1] + 1);
  if (!range.intersectsNode(a)) return null;
  // The sentence must take the whole link: if the range starts or ends inside
  // it (link at the very start/end of the paragraph), extend it, otherwise
  // deleteContents() leaves an empty <a> behind.
  if (a.contains(range.startContainer)) range.setStartBefore(a);
  if (a.contains(range.endContainer)) range.setEndAfter(a);
  // Any element in the sentence other than the link (and its own children)? Then stop.
  const fragment = range.cloneContents();
  const elements = Array.from(fragment.querySelectorAll("*"));
  const others = elements.filter((el) => el.tagName !== "A" && !el.closest("a"));
  if (others.length || fragment.querySelectorAll("a").length !== 1) return null;

  const shell = a.cloneNode(false);
  shell.textContent = parts.link;
  range.deleteContents();
  const out = doc.createDocumentFragment();
  if (parts.pre) out.appendChild(doc.createTextNode(parts.pre));
  out.appendChild(shell);
  if (parts.post) out.appendChild(doc.createTextNode(parts.post));
  range.insertNode(out);
  removeEmptyLinks(body, shell.getAttribute("href"));
  body.normalize();

  return setAtPath(block.attributes, link.path, body.innerHTML);
};

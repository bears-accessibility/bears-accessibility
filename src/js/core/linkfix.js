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
import { HIDDEN, sentenceEnds } from "./sentences";
import { GENERIC_LINK_TEXTS, normalizeLinkText } from "./links";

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
  let after = link.after || "";
  // "Want to see the photos? [Click here]." → "Want to see the photos?" (no "?.")
  if (/[.?!…]\s*$/.test(before) && /^[.,;:]/.test(after)) after = after.slice(1);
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

const visible = (text) => text.split(HIDDEN).join("");

/** Keep previews short: the sentence(s) around the link, at most ~`max` chars. */
const clip = (before, after, max = 70) =>
  [
    before.length > max ? `…${before.slice(-max).replace(/^\S*\s/, "")}` : before,
    after.length > max ? `${after.slice(0, max).replace(/\s\S*$/, "")}…` : after,
  ].map(visible);

/** Where the line of the link starts in `before` and ends in `after`. */
const lineBounds = (link) => ({
  from: (link.breaksBefore || []).slice(-1)[0] || 0,
  to: (link.breaksAfter || [])[0] ?? (link.after || "").length,
});

/** `text` with `mark` at the line breaks, so lines do not read as one. */
const withBreaks = (text, breaks, mark) =>
  [...(breaks || [])].reverse().reduce(
    (t, i) => (i <= t.length ? `${t.slice(0, i).replace(/\s+$/, "")}${mark}${t.slice(i).replace(/^\s+/, "")}` : t),
    text,
  );

/** Preview of "replace": { before, link, after } plain-text parts. */
export const previewReplace = (link, newText) => {
  const { from, to } = lineBounds(link);
  const [before, after] = clip((link.before || "").slice(from).replace(/^\s+/, ""), (link.after || "").slice(0, to));
  return { before, link: newText, after };
};

/** Preview of "relink": the anchor words become the link, the old text disappears. */
export const previewRelink = (link, anchor) => {
  const text = textWithoutLink({
    before: withBreaks(link.before || "", link.breaksBefore, " "),
    after: withBreaks(link.after || "", link.breaksAfter, " "),
  });
  const i = text.indexOf(normalizeWs(anchor));
  if (i < 0) return null;
  const [before, after] = clip(text.slice(0, i), text.slice(i + normalizeWs(anchor).length));
  return { before, link: normalizeWs(anchor), after };
};

/** Is `anchor` usable: present in the text outside the link, not empty, not the link itself? */
export const canRelink = (link, anchor) =>
  link.kind === "richtext" &&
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
  // "… photos? [Click here]." → "… photos?" – the sentence already ended.
  if (prev?.nodeType === 3 && /[.?!…]\s*$/.test(prev.nodeValue) && next?.nodeType === 3 && /^[.,;:]/.test(next.nodeValue)) {
    next.nodeValue = next.nodeValue.slice(1);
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

/** How much of the text on each side of a link the AI sees. */
export const CONTEXT_MAX = 600;

/** Paragraph text with the link marked as [[text]] – what the AI sees. "⏎" is a line break. */
export const markedContext = (link, max = CONTEXT_MAX) => {
  const before = visible(withBreaks(link.before || "", link.breaksBefore, " ⏎ "));
  const after = visible(withBreaks(link.after || "", link.breaksAfter, " ⏎ "));
  const b = before.length > max ? `…${before.slice(-max)}` : before;
  const a = after.length > max ? `${after.slice(0, max)}…` : after;
  return `${b}[[${link.text}]]${a}`;
};

/* ---------- rewrite: the AI rewrites the sentence that contains the link ---------- */

const ENUMERATOR = /^(\d+\.|[a-z]\)|[-–•*])\s+/i;

/** The original sentence that contains the link (plain text). */
export const originalSentence = (link) => {
  const { start, end } = sentenceBounds(link);
  return visible(`${(link.before || "").slice(start)}${link.text}${(link.after || "").slice(0, end)}`);
};

/** Keep a list number such as "1. " if the AI dropped it from the rewrite. */
const withEnumerator = (link, rewrite) => {
  const m = ENUMERATOR.exec(originalSentence(link));
  const text = normalizeWs(rewrite || "");
  return m && !text.startsWith(m[1]) ? `${m[0]}${text}` : text;
};

/**
 * Where the sentence containing the link starts (index in `before`) and ends
 * (exclusive index in `after`). A sentence stays on its own line.
 */
export const sentenceBounds = (link) => {
  const before = link.before || "";
  const after = link.after || "";
  // "Link" stands in for the link itself.
  let start = sentenceEnds(`${before}Link`).filter((i) => i <= before.length).pop() || 0;
  start = Math.max(start, lineBounds(link).from);
  while (/[\s\u2063]/.test(before[start] || "")) start++;
  const first = sentenceEnds(`Link${after}`).find((i) => i > 4);
  let end = Math.min(first ? first - 4 : after.length, lineBounds(link).to);
  while (end > 0 && /\s/.test(after[end - 1])) end--;
  return { start, end };
};

/** Did the AI see the whole sentence? Only then can it be replaced. */
const seenByAi = (link) => {
  const { start, end } = sentenceBounds(link);
  return (link.before || "").length - start <= CONTEXT_MAX - 20 && end <= CONTEXT_MAX - 20;
};

/**
 * "x [[y]] z" → { pre: "x ", link: "y", post: " z" }, or null when unusable:
 * exactly one [[link]], on word boundaries. A generic or URL link text must be
 * gone from the whole sentence; any other text (e.g. two links with the same
 * words) may stay inside a longer, more specific link, but must change.
 */
export const parseRewrite = (rewrite, oldText = "") => {
  const m = /^([^[\]]*)\[\[([^[\]]+)\]\]([^[\]]*)$/.exec(normalizeWs(rewrite || ""));
  if (!m) return null;
  if (/[\p{L}\p{N}]$/u.test(m[1]) || /^[\p{L}\p{N}]/u.test(m[3])) return null;
  const old = normalizeWs(oldText).toLowerCase();
  if (old) {
    const mustGo = GENERIC_LINK_TEXTS.has(normalizeLinkText(old)) || /^(https?:\/\/|www\.)/.test(old);
    if (mustGo && `${m[1]} ${m[2]} ${m[3]}`.toLowerCase().includes(old)) return null;
    if (normalizeWs(m[2]).toLowerCase() === old) return null;
  }
  return { pre: m[1], link: m[2].trim(), post: m[3] };
};

export const previewRewrite = (link, rewrite) => {
  const parts = parseRewrite(withEnumerator(link, rewrite), link.text);
  if (!parts) return null;
  const { start, end } = sentenceBounds(link);
  const { from, to } = lineBounds(link);
  const [before, after] = clip(
    ((link.before || "").slice(from, start) + parts.pre).replace(/^\s+/, ""),
    parts.post + (link.after || "").slice(end, to),
  );
  return { before, link: parts.link, after };
};

/**
 * Replace the sentence that contains the link with the AI rewrite. Only when
 * that sentence holds no markup other than the link itself (so no bold text,
 * other links or language spans are lost); otherwise returns null and the
 * editor copies the sentence by hand.
 */
const FORMATTING_TAGS = new Set(["STRONG", "B", "EM", "I", "U", "MARK", "S", "SMALL", "SPAN", "CODE", "SUB", "SUP"]);

export const rewriteSentence = (block, link, rewrite) => {
  const parts = parseRewrite(withEnumerator(link, rewrite), link.text);
  if (!parts || link.kind !== "richtext" || !seenByAi(link)) return null;
  // A "rewrite" that is much shorter than the sentence would lose text.
  const written = `${parts.pre}${parts.link}${parts.post}`.length;
  if (written < 0.6 * (originalSentence(link).length - link.text.length)) return null;
  const html = toHtml(getAtPath(block.attributes, link.path));
  const body = parseHtml(html);
  const doc = body.ownerDocument;
  const a = body.querySelectorAll("a")[link.index];
  if (!a) return null;

  // Whitespace-collapsed text of the whole rich text, mapped back to DOM positions.
  const walker = doc.createTreeWalker(body, 4 /* SHOW_TEXT */);
  const map = [];
  const flat = [];
  let linkEnd = -1;
  let lastWasSpace = true;
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    for (let i = 0; i < node.nodeValue.length; i++) {
      const isSpace = /[\s\u00a0]/.test(node.nodeValue[i]);
      if (isSpace && lastWasSpace) continue;
      if (!isSpace && a.contains(node)) linkEnd = map.length;
      map.push([node, i]);
      flat.push(isSpace ? " " : node.nodeValue[i]);
      lastWasSpace = isSpace;
    }
  }
  const { start, end } = sentenceBounds(link);
  const from = start;
  // A space at the end of the link is not part of `after`.
  const skip = flat[linkEnd + 1] === " " && !/^\s/.test(link.after || "") ? 1 : 0;
  const to = linkEnd + skip + end;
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

  // Inline formatting around the link (bold, italic…) is kept when it wraps
  // either just the link or the whole sentence; formatting that covers only
  // part of the sentence cannot be mapped onto new words, so we stop.
  const linkWrappers = [];
  const sentenceWrappers = [];
  for (let el = a.parentElement; el && el !== body; el = el.parentElement) {
    if (!FORMATTING_TAGS.has(el.tagName)) return null;
    // Compare by the element's text, not its boundary: a range starting at
    // the first character of a <strong> covers it as much as one starting before it.
    const texts = [];
    const tw = doc.createTreeWalker(el, 4 /* SHOW_TEXT */);
    for (let t = tw.nextNode(); t; t = tw.nextNode()) if (t.nodeValue.trim()) texts.push(t);
    const own = doc.createRange();
    if (texts.length) {
      const first = texts[0];
      const last = texts[texts.length - 1];
      own.setStart(first, first.nodeValue.search(/\S/));
      own.setEnd(last, last.nodeValue.trimEnd().length);
    } else {
      own.selectNodeContents(el);
    }
    const coversEl =
      range.compareBoundaryPoints(Range.START_TO_START, own) <= 0 &&
      range.compareBoundaryPoints(Range.END_TO_END, own) >= 0;
    if (coversEl) {
      if (el.contains(range.startContainer) || range.startContainer === el) range.setStartBefore(el);
      if (el.contains(range.endContainer) || range.endContainer === el) range.setEndAfter(el);
      (normalizeWs(el.textContent) === normalizeWs(a.textContent) ? linkWrappers : sentenceWrappers).push(el);
    } else if (!(own.compareBoundaryPoints(Range.START_TO_START, range) <= 0 && own.compareBoundaryPoints(Range.END_TO_END, range) >= 0)) {
      return null; // overlaps only part of the sentence
    }
  }

  // Any other element in the sentence (partial bold, a second link…)? Then stop.
  const fragment = range.cloneContents();
  const linkClone = fragment.querySelector("a");
  const allowed = new Set();
  for (let p = linkClone?.parentElement; p; p = p.parentElement) allowed.add(p);
  const others = Array.from(fragment.querySelectorAll("*")).filter(
    (el) => el.tagName !== "A" && !el.closest("a") && !allowed.has(el),
  );
  if (others.length || fragment.querySelectorAll("a").length !== 1) return null;

  const shell = a.cloneNode(false);
  shell.textContent = parts.link;
  let linkNode = shell;
  for (const w of linkWrappers) {
    const clone = w.cloneNode(false);
    clone.appendChild(linkNode);
    linkNode = clone;
  }
  range.deleteContents();
  let out = doc.createDocumentFragment();
  if (parts.pre) out.appendChild(doc.createTextNode(parts.pre));
  out.appendChild(linkNode);
  if (parts.post) out.appendChild(doc.createTextNode(parts.post));
  for (const w of sentenceWrappers) {
    const clone = w.cloneNode(false);
    clone.appendChild(out);
    out = clone;
  }
  range.insertNode(out);
  removeEmptyLinks(body, shell.getAttribute("href"));
  body.normalize();

  return setAtPath(block.attributes, link.path, body.innerHTML);
};

/**
 * Deterministic content checks added in 1.3 (no WordPress imports, so they
 * can be unit-tested). Each check has a detector and, where possible, the
 * transformation that repairs it. HTML in, HTML out.
 */
import { normalizeWs, parseHtml, unwrapLang } from "./text";

/* ------------------------------------------------------------------ */
/* Possible list (WCAG 1.3.1)                                          */
/* ------------------------------------------------------------------ */

// "- item", "– item", "• item", "* item", "1. item", "1) item", "a) item", "a. item"
const BULLET = /^[-–—•*▪◦·]\s+/;
const NUMBERED = /^(?:\d{1,3}|[a-zA-Z])[.)]\s+/;

/** Marker of one line of text: { ordered } or null. */
export const listMarker = (text) => {
  const t = (text || "").trimStart();
  if (BULLET.test(t)) return { ordered: false };
  // A single capital letter + "." is often an initial ("A. Kovács"): only ")" counts for letters.
  if (/^[A-Z]\.\s/.test(t)) return null;
  if (NUMBERED.test(t)) return { ordered: true };
  return null;
};

/** Removes the list marker from the start of an HTML fragment (keeps inline formatting). */
export const stripMarker = (html) => {
  const body = parseHtml(html);
  const walker = body.ownerDocument.createTreeWalker(body, 4 /* NodeFilter.SHOW_TEXT */);
  let node = walker.nextNode();
  while (node && !node.nodeValue.trim()) node = walker.nextNode();
  if (node) node.nodeValue = node.nodeValue.trimStart().replace(BULLET, "").replace(NUMBERED, "");
  return body.innerHTML.trim();
};

const splitLines = (html) =>
  unwrapLang(html || "")
    .split(/<br\s*\/?>/i)
    .map((part) => ({ html: part.trim(), text: normalizeWs(parseHtml(part).textContent) }))
    .filter((line) => line.text);

/**
 * A paragraph whose lines (separated by line breaks) are list items.
 * An optional first line without a marker is kept as an introduction
 * ("Bring:" + items). Returns { intro, ordered, items } or null.
 */
export const listInParagraph = (html) => {
  const lines = splitLines(html);
  if (lines.length < 2) return null;
  const intro = listMarker(lines[0].text) ? null : lines[0];
  const itemLines = intro ? lines.slice(1) : lines;
  if (itemLines.length < 2) return null;
  const markers = itemLines.map((l) => listMarker(l.text));
  if (markers.some((m) => !m)) return null;
  return {
    intro: intro ? intro.html : "",
    ordered: markers.every((m) => m.ordered),
    items: itemLines.map((l) => stripMarker(l.html)),
  };
};

/**
 * A run of single-line paragraphs that each start with a marker.
 * htmls: the paragraphs in document order, starting at the candidate.
 * Returns { count, ordered, items } for a run of at least 2, else null.
 */
export const listRun = (htmls) => {
  const run = [];
  for (const html of htmls) {
    const lines = splitLines(html);
    if (lines.length !== 1) break;
    const marker = listMarker(lines[0].text);
    if (!marker) break;
    run.push({ html: lines[0].html, marker });
  }
  if (run.length < 2) return null;
  return {
    count: run.length,
    ordered: run.every((r) => r.marker.ordered),
    items: run.map((r) => stripMarker(r.html)),
  };
};

/* ------------------------------------------------------------------ */
/* Underlined text that is not a link (WCAG 1.3.1 / 1.4.1)             */
/* ------------------------------------------------------------------ */

const isUnderlineElement = (el) =>
  el.tagName === "U" || /text-decoration[^;]*underline/i.test(el.getAttribute("style") || "");

const underlineElements = (body) =>
  [...body.querySelectorAll("u, [style]")].filter(
    (el) => isUnderlineElement(el) && !el.closest("a") && !el.querySelector("a"),
  );

/** Underlined passages (outside links): their texts. */
export const findUnderlines = (html) =>
  underlineElements(parseHtml(html))
    .map((el) => normalizeWs(el.textContent))
    .filter(Boolean);

/** Removes underlining outside links; other inline styles are kept. */
export const removeUnderlines = (html) => {
  const body = parseHtml(html);
  for (const el of underlineElements(body)) {
    const rest = (el.getAttribute("style") || "")
      .split(";")
      .map((d) => d.trim())
      .filter((d) => d && !/^text-decoration/i.test(d))
      .join("; ");
    if (el.tagName === "U" || (el.tagName === "SPAN" && !rest && el.attributes.length <= 1)) {
      el.replaceWith(...el.childNodes);
    } else if (rest) {
      el.setAttribute("style", `${rest};`);
    } else {
      el.removeAttribute("style");
    }
  }
  return body.innerHTML;
};

/** Are all the words of `el` already inside a `selector` element? */
const allMarked = (el, selector) => {
  if (el.closest(selector)) return true;
  const walker = el.ownerDocument.createTreeWalker(el, 4 /* SHOW_TEXT */);
  let words = false;
  while (walker.nextNode()) {
    if (!walker.currentNode.nodeValue.trim()) continue;
    words = true;
    if (!walker.currentNode.parentElement.closest(selector)) return false;
  }
  return words;
};

/**
 * Removes every underline and, if asked, puts bold (<strong>) or italic (<em>)
 * in its place. Text that is already bold / italic is not wrapped twice.
 * style: "bold" | "italic" | "none"
 */
export const replaceUnderlines = (html, style = "none") => {
  if (style === "none") return removeUnderlines(html);
  const tag = style === "bold" ? "strong" : "em";
  const already = style === "bold" ? "strong, b" : "em, i";
  const body = parseHtml(html);
  for (const el of underlineElements(body)) {
    const covered = allMarked(el, already);
    // Partly bold already: one bold around all of it, not bold inside bold.
    if (!covered) el.querySelectorAll(already).forEach((x) => !x.attributes.length && x.replaceWith(...x.childNodes));
    const rest = (el.getAttribute("style") || "")
      .split(";")
      .map((d) => d.trim())
      .filter((d) => d && !/^text-decoration/i.test(d))
      .join("; ");
    const plain = el.tagName === "U" || (el.tagName === "SPAN" && !rest && el.attributes.length <= 1);
    let target = el;
    if (plain) {
      target = body.ownerDocument.createElement(covered ? "span" : tag);
      target.append(...el.childNodes);
      if (covered) el.replaceWith(...target.childNodes);
      else el.replaceWith(target);
      continue;
    }
    if (rest) el.setAttribute("style", `${rest};`);
    else el.removeAttribute("style");
    if (!covered) {
      const wrap = body.ownerDocument.createElement(tag);
      wrap.append(...target.childNodes);
      target.append(wrap);
    }
  }
  return body.innerHTML;
};

/* ------------------------------------------------------------------ */
/* Links without a destination (WCAG 4.1.2 / 2.1.1)                     */
/* ------------------------------------------------------------------ */

const isDeadHref = (href) => {
  if (href === null) return true;
  const h = href.trim();
  return h === "" || h === "#" || /^javascript:/i.test(h);
};

/** Links that go nowhere: [{ index, text }] (index = position among all <a>). */
export const findDeadLinks = (html) =>
  [...parseHtml(html).querySelectorAll("a")]
    .map((a, index) => ({ index, text: normalizeWs(a.textContent), dead: isDeadHref(a.getAttribute("href")) }))
    .filter((l) => l.dead && l.text)
    .map(({ index, text }) => ({ index, text }));

/** Sets the destination of the n-th link. */
export const setLinkHref = (html, index, url) => {
  const body = parseHtml(html);
  const a = body.querySelectorAll("a")[index];
  if (a) a.setAttribute("href", url);
  return body.innerHTML;
};

/** Removes the n-th link but keeps its text. */
export const unwrapLink = (html, index) => {
  const body = parseHtml(html);
  const a = body.querySelectorAll("a")[index];
  if (a) a.replaceWith(...a.childNodes);
  return body.innerHTML;
};

/* ------------------------------------------------------------------ */
/* Embedded content without a title (WCAG 4.1.2)                        */
/* ------------------------------------------------------------------ */

const hasName = (el) =>
  ["title", "aria-label", "aria-labelledby"].some((a) => (el.getAttribute(a) || "").trim());

/** Iframes without an accessible name: [{ index, src }]. */
export const findUntitledIframes = (html) =>
  [...parseHtml(html).querySelectorAll("iframe")]
    .map((el, index) => ({ index, src: el.getAttribute("src") || "", named: hasName(el) }))
    .filter((f) => !f.named)
    .map(({ index, src }) => ({ index, src }));

/** Sets the title of the n-th iframe. */
export const setIframeTitle = (html, index, title) => {
  const body = parseHtml(html);
  const el = body.querySelectorAll("iframe")[index];
  if (el) el.setAttribute("title", title);
  return body.innerHTML;
};

/* ------------------------------------------------------------------ */
/* Empty paragraphs used as spacing                                     */
/* ------------------------------------------------------------------ */

export const isEmptyParagraphHtml = (html) =>
  // A comment is something too: <!--more--> or <!--nextpage--> in a Classic block.
  !normalizeWs(parseHtml(html).textContent) && !/<(img|svg|iframe|video|audio)\b|<!--/i.test(html || "");

/* ------------------------------------------------------------------ */
/* Justified text (WCAG 1.4.8)                                          */
/* ------------------------------------------------------------------ */

export const isJustified = (attributes = {}) =>
  attributes.align === "justify" ||
  attributes.textAlign === "justify" ||
  attributes.style?.typography?.textAlign === "justify" ||
  /\bhas-text-align-justify\b/.test(attributes.className || "");

/** Inline "text-align: justify" inside HTML (pasted from a word processor, Classic block). */
export const hasJustifiedHtml = (html) => /text-align\s*:\s*justify/i.test(html || "");

/** target: "left" (default: the inline rule is removed), "center" or "right". */
export const unjustifyHtml = (html, target = "left") => {
  const body = parseHtml(html);
  body.querySelectorAll("[style]").forEach((el) => {
    const rest = (el.getAttribute("style") || "")
      .split(";")
      .map((d) => d.trim())
      .filter(Boolean)
      .map((d) => (/^text-align\s*:\s*justify/i.test(d) ? (target === "left" ? "" : `text-align: ${target}`) : d))
      .filter(Boolean)
      .join("; ");
    if (rest) el.setAttribute("style", `${rest};`);
    else el.removeAttribute("style");
  });
  return body.innerHTML;
};

/**
 * Attributes that replace justification. target: "left" (the default
 * alignment: the setting is simply removed), "center" or "right".
 */
export const unjustifiedAttributes = (attributes = {}, target = "left") => {
  const value = target === "left" ? undefined : target;
  const out = {};
  if (attributes.align === "justify") out.align = value;
  if (attributes.textAlign === "justify") out.textAlign = value;
  if (attributes.style?.typography?.textAlign === "justify") {
    const typography = { ...attributes.style.typography };
    if (value) typography.textAlign = value;
    else delete typography.textAlign;
    const style = { ...attributes.style, typography };
    // No empty objects left behind in the block comment.
    if (!Object.keys(typography).length) delete style.typography;
    out.style = Object.keys(style).length ? style : undefined;
  }
  if (/\bhas-text-align-justify\b/.test(attributes.className || "")) {
    const cleaned = attributes.className.replace(/\s*\bhas-text-align-justify\b/g, "").trim();
    // The block adds has-text-align-* itself from its align attribute.
    out.className = cleaned || undefined;
  }
  return out;
};

/* ------------------------------------------------------------------ */
/* Media (WCAG 1.2.2, 1.4.2, 2.2.2)                                     */
/* ------------------------------------------------------------------ */

/** Captions or subtitles among a video block's text tracks. */
export const hasCaptionTrack = (tracks) =>
  (tracks || []).some((t) => /^(captions|subtitles)$/i.test(t?.kind || "subtitles") && t?.src);

/**
 * Playback problems of an audio / video block:
 *  - "sound":  starts playing with sound by itself (1.4.2)
 *  - "motion": a silent video starts by itself and cannot be paused (2.2.2)
 */
export const playbackProblem = (name, attributes = {}) => {
  if (!attributes.autoplay || !attributes.src) return null;
  if (name === "core/audio") return "sound";
  if (name === "core/video") {
    if (!attributes.muted) return "sound";
    if (attributes.controls === false) return "motion";
  }
  return null;
};

/** Number of frames in GIF data: more than one means animated. */
export const gifFrameCount = (bytes) => {
  // Graphic Control Extension: 0x21 0xF9 0x04 – one per frame in practice.
  let count = 0;
  for (let i = 0; i < bytes.length - 2; i++) {
    if (bytes[i] === 0x21 && bytes[i + 1] === 0xf9 && bytes[i + 2] === 0x04) count++;
  }
  return count;
};

export const isGifUrl = (url) => /\.gif(?:[?#]|$)/i.test(url || "");

/**
 * How long a GIF moves, read from the file:
 *   frames   – number of frames
 *   pass     – seconds of one run (browsers show delays under 0.02 s as 0.1 s)
 *   infinite – repeats forever (NETSCAPE2.0 loop count 0)
 *   duration – total seconds it moves (Infinity when it repeats forever)
 * Without a loop extension a GIF plays once; loop count N plays N + 1 times.
 */
export const gifTiming = (bytes) => {
  let frames = 0;
  let centis = 0;
  let loops = null; // null: no loop extension
  for (let i = 0; i < bytes.length - 5; i++) {
    if (bytes[i] === 0x21 && bytes[i + 1] === 0xf9 && bytes[i + 2] === 0x04) {
      frames++;
      const delay = bytes[i + 4] | (bytes[i + 5] << 8);
      centis += delay < 2 ? 10 : delay;
    } else if (
      loops === null &&
      bytes[i] === 0x21 && bytes[i + 1] === 0xff && bytes[i + 2] === 0x0b &&
      String.fromCharCode(...bytes.slice(i + 3, i + 14)) === "NETSCAPE2.0"
    ) {
      loops = bytes[i + 16] | (bytes[i + 17] << 8);
    }
  }
  const pass = centis / 100;
  const infinite = frames > 1 && loops === 0;
  const runs = loops === null ? 1 : loops + 1;
  return { frames, pass, infinite, duration: frames > 1 ? (infinite ? Infinity : pass * runs) : 0 };
};

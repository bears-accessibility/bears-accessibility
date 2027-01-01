/**
 * Detection helpers of the 1.8 rules, free of React and WordPress packages so
 * they can be unit tested (src/js/__tests__/checks18.test.js).
 */
import { isFootnoteRef, parseHtml, toPlainText } from "./text";
import { calculateContrast } from "../ColorHelper";

/* ---------- decorative Unicode letters ---------- */

// Mathematical alphanumerics, circled, squared and full-width letters.
const FANCY = /[\u210E\u{1D400}-\u{1D7FF}\u{24B6}-\u{24E9}\u{1F130}-\u{1F189}\uFF21-\uFF3A\uFF41-\uFF5A]/gu;
/** Fewer than this is a symbol in a formula, not a styled word. */
const MIN_FANCY = 3;

export const fancyWords = (text) =>
  String(text || "")
    .split(/\s+/u)
    .filter((word) => (word.match(FANCY) || []).length >= MIN_FANCY);

export const plainLetters = (value) => String(value || "").replace(FANCY, (ch) => ch.normalize("NFKC"));

/** Which letters only imitate bold or italic formatting (Unicode code points). */
const STYLES = [
  { tags: ["strong"], ranges: [[0x1d400, 0x1d433], [0x1d5d4, 0x1d607], [0x1d7ce, 0x1d7d7], [0x1d7ec, 0x1d7f5]] },
  { tags: ["em"], ranges: [[0x210e, 0x210e], [0x1d434, 0x1d467], [0x1d608, 0x1d63b]] },
  { tags: ["strong", "em"], ranges: [[0x1d468, 0x1d49b], [0x1d63c, 0x1d66f]] },
];
const styleOf = (ch) => {
  const code = ch.codePointAt(0);
  return STYLES.find((s) => s.ranges.some(([a, b]) => code >= a && code <= b)) || null;
};

/** Cuts a text into runs of one style; spaces between two equal runs join them. */
const styleRuns = (text) => {
  const runs = [];
  for (const ch of text) {
    const style = styleOf(ch);
    const last = runs[runs.length - 1];
    if (last && last.style === style) last.text += ch;
    else runs.push({ style, text: ch });
  }
  for (let i = 1; i < runs.length - 1; i++) {
    if (!runs[i].style && /^\s+$/u.test(runs[i].text) && runs[i - 1].style && runs[i - 1].style === runs[i + 1].style) {
      runs[i - 1].text += runs[i].text + runs[i + 1].text;
      runs.splice(i, 2);
      i--;
    }
  }
  return runs;
};

/** Like plainLetters, but bold / italic looking letters get real formatting. */
export const formattedLetters = (html) => {
  const body = parseHtml(html);
  const doc = body.ownerDocument;
  const walker = doc.createTreeWalker(body, 4 /* text nodes */);
  const nodes = [];
  while (walker.nextNode()) nodes.push(walker.currentNode);
  for (const node of nodes) {
    const fragment = doc.createDocumentFragment();
    for (const run of styleRuns(node.nodeValue)) {
      let piece = doc.createTextNode(plainLetters(run.text));
      for (const tag of [...(run.style?.tags || [])].reverse()) {
        if (node.parentElement?.closest(tag === "strong" ? "strong, b" : "em, i")) continue;
        const element = doc.createElement(tag);
        element.appendChild(piece);
        piece = element;
      }
      fragment.appendChild(piece);
    }
    node.replaceWith(fragment);
  }
  return body.innerHTML;
};

/* ---------- links to a place that does not exist ---------- */

/** "#…" addresses of an HTML fragment. */
export const hashLinks = (html) =>
  [...parseHtml(html).querySelectorAll("a[href^='#']")]
    // A footnote number points to the footnote list of the published page.
    .filter((a) => !isFootnoteRef(a))
    .map((a) => ({
      href: a.getAttribute("href"),
      text: a.textContent.trim(),
    }));

export const htmlIds = (html) =>
  [...parseHtml(html).querySelectorAll("[id], a[name]")].map((el) => el.getAttribute("id") || el.getAttribute("name"));

/** Is this "#…" address answered by one of the anchors? */
export const anchorExists = (href, anchors) => {
  const raw = String(href || "").slice(1);
  if (!raw || raw.toLowerCase() === "top") return true;
  let decoded = raw;
  try {
    decoded = decodeURIComponent(raw);
  } catch (e) {
    // Keep the address as written.
  }
  return anchors.has(raw) || anchors.has(decoded);
};

/** Removes the links that point to `href`; their text stays. */
export const removeLinks = (html, href) => {
  const body = parseHtml(html);
  [...body.querySelectorAll("a")].filter((a) => a.getAttribute("href") === href).forEach((a) => a.replaceWith(...a.childNodes));
  return body.innerHTML;
};

/** Does a heading look like the target the link text names? */
export const sameWords = (a, b) => {
  const norm = (v) => String(v || "").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
  const [x, y] = [norm(a), norm(b)];
  return x.length > 3 && y.length > 3 && (` ${x} `.includes(` ${y} `) || ` ${y} `.includes(` ${x} `));
};

export const setHref = (html, from, to) => {
  const body = parseHtml(html);
  body.querySelectorAll("a[href]").forEach((a) => {
    if (a.getAttribute("href") === from) a.setAttribute("href", to);
  });
  return body.innerHTML;
};

export const slugify = (text) =>
  toPlainText(text)
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);

/* ---------- words marked by color alone ---------- */

const COLORED = "mark.has-inline-color, mark[style*='color'], span[style*='color']";
const EMPHASIS = "a, strong, b, em, i, u, s, del, code";

const isColored = (el) => {
  if (el.classList.contains("has-inline-color")) return true;
  const style = el.getAttribute("style") || "";
  if (/(^|;)\s*color\s*:/i.test(style)) return true;
  const background = /background-color\s*:\s*([^;]+)/i.exec(style)?.[1].trim();
  return !!background && !/^(transparent|inherit|rgba\(\s*0\s*,\s*0\s*,\s*0\s*,\s*0\s*\))$/i.test(background);
};

const colorOnlyElements = (body) => {
  const whole = body.textContent.trim();
  return [...body.querySelectorAll(COLORED)].filter((el) => {
    const text = el.textContent.trim();
    if (!text || !/\p{L}|\p{N}/u.test(text) || text === whole) return false;
    if (text.split(/\s+/u).length > 6 || !isColored(el)) return false;
    return !el.closest(EMPHASIS) && !el.querySelector(EMPHASIS);
  });
};

/** Short pieces of a text that only their color sets apart. */
export const colorOnlyRuns = (html) => colorOnlyElements(parseHtml(html)).map((el) => el.textContent.trim());

export const boldColorRuns = (html) => {
  const body = parseHtml(html);
  colorOnlyElements(body).forEach((el) => {
    const strong = el.ownerDocument.createElement("strong");
    while (el.firstChild) strong.appendChild(el.firstChild);
    el.appendChild(strong);
  });
  return body.innerHTML;
};

/* ---------- text on the picture of a Cover block ---------- */

const hex = (rgb) => `rgb(${rgb.map((c) => Math.round(c)).join(",")})`;
export const blend = (top, bottom, alpha) => bottom.map((c, i) => top[i] * alpha + c * (1 - alpha));

/** Share of the picture's points on which `textColor` is readable. */
export const readableShare = (samples, textColor, overlay, opacity, required) =>
  samples.filter((p) => calculateContrast(textColor, hex(blend(overlay, p, opacity))) >= required).length / samples.length;

export const READABLE_SHARE = 0.9;

/**
 * The weakest black or white layer (percent, steps of 10) that makes the text
 * readable: black under light text, white under dark text. Null if none does.
 */
export const layerFor = (samples, textColor, required) => {
  const onBlack = calculateContrast(textColor, "rgb(0,0,0)");
  const onWhite = calculateContrast(textColor, "rgb(255,255,255)");
  const overlay = onBlack >= onWhite ? [0, 0, 0] : [255, 255, 255];
  for (let dim = 10; dim <= 100; dim += 10) {
    if (readableShare(samples, textColor, overlay, dim / 100, required) >= READABLE_SHARE) return { dim, overlay };
  }
  return null;
};

/* ---------- flashing animations (WCAG 2.3.1) ---------- */

/**
 * Most flashes within one second. `frames`: [{ lum: array of relative
 * luminance 0–1, duration: seconds }]. A flash is a pair of opposing changes of
 * at least 0.1 over a quarter of the picture, the darker state below 0.8.
 */
export const flashesPerSecond = (frames) => {
  const changes = [];
  let time = 0;
  let last = 0;
  let reference = frames[0]?.lum;
  for (let i = 1; i < frames.length; i++) {
    time += frames[i - 1].duration;
    const lum = frames[i].lum;
    let up = 0;
    let down = 0;
    for (let p = 0; p < lum.length; p++) {
      const d = lum[p] - reference[p];
      if (Math.abs(d) < 0.1 || Math.min(lum[p], reference[p]) >= 0.8) continue;
      if (d > 0) up++;
      else down++;
    }
    const direction = up >= lum.length / 4 ? 1 : down >= lum.length / 4 ? -1 : 0;
    if (!direction) continue;
    reference = lum;
    if (direction !== last) changes.push(time);
    last = direction;
  }
  let most = 0;
  for (let i = 0, j = 0; i < changes.length; i++) {
    while (changes[i] - changes[j] >= 1) j++;
    most = Math.max(most, i - j + 1);
  }
  return Math.floor(most / 2);
};

/** The frames of an animation as played for `seconds`, starting over at its end. */
export const loopedFrames = (frames, seconds) => {
  const out = [...frames];
  let time = frames.reduce((sum, f) => sum + f.duration, 0);
  for (let i = 0; frames.length && time < seconds - 0.001 && out.length < 600; i++) {
    const frame = frames[i % frames.length];
    out.push(frame);
    time += frame.duration;
  }
  return out;
};

/* ---------- small click targets (WCAG 2.5.8) ---------- */

/** Is any target smaller than 24 px AND closer than 24 px to a neighbor? */
export const crowdedSmallTargets = (rects) => {
  const center = (r) => [r.left + r.width / 2, r.top + r.height / 2];
  return rects.some((r, i) => {
    if (!r.width || !r.height || (r.width >= 23.5 && r.height >= 23.5)) return false;
    const [x, y] = center(r);
    return rects.some((o, j) => {
      if (i === j) return false;
      const [ox, oy] = center(o);
      return Math.hypot(x - ox, y - oy) < 24;
    });
  });
};

/* ---------- video description ---------- */

const DESCRIPTION = /(video ?description|description of the video|audio description|videó leírás|videó leírása|narráció|videobeschreibung|audiodeskription)/i;
export const mentionsDescription = (text) => DESCRIPTION.test(String(text || ""));

/* ---------- linked PDF files ---------- */

export const pdfLinks = (html) =>
  [...parseHtml(html).querySelectorAll("a[href]")]
    .map((a) => a.getAttribute("href"))
    .filter((href) => /\.pdf(?:[?#]|$)/i.test(href));

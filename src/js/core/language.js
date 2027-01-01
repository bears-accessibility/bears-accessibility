/**
 * Step 0 of every text-generating rule: which language must the output be in?
 *
 *   element-level lang  ->  page (post / site) lang  ->  detected from text
 *   -> if still unreliable: human review
 *
 * NOTE: the <html lang> of the editor iframe follows the ADMIN UI language,
 * not the content language, so it is deliberately ignored here.
 */
import { settings } from "./settings";

/**
 * Lightweight, dependency-free detector: function-word (stop word) frequency.
 * Much more reliable on short web texts than trigram models (franc-min
 * classified "Kattintson ide a további információkért…" as Spanish), and it
 * costs nothing. Languages outside the list simply stay "unknown".
 */
const STOP_WORDS = {
  hu: "a az és hogy nem is egy van volt meg de csak ha már mint még ezt ez azt vagy kell lehet minden után között által igen nagyon itt ide ott amely amelyek valamint illetve továbbá szerint számára alatt felett mellett ki be fel le el át rá kattintson további",
  en: "the and of to in is that for it with as was on are be this by from or an at which have not but they you were has their all can will more one there about been would if also its into than other when here our your",
  de: "der die das und ist nicht ein eine zu den mit von sich auf für im dem des auch es als an wie aus bei nach oder wird sind war hier mehr über sie wir ich",
  fr: "le la les et est un une des du de en que qui dans pour pas sur au avec ce il elle sont par plus ne se nous vous leur cette mais",
  es: "el la los las y es un una de del en que por con para no se su al lo como más pero sus le ya o este está son",
  it: "il lo la i gli le e è un una di del della in che per con non si su al come più ma sono questo anche nel alla",
  la: "et est in non ad cum quod sed ut qui quae quam per ex de sunt esse enim autem vel atque nec ab hic ille sine",
  ro: "și este în de la cu un o care pe nu pentru din mai ca sunt sau al ale fost acest această",
  pl: "i w nie na się z do że jest to jak ale o od po tak dla jego przez już są",
  cs: "a v se na je že to s z do jako ale o pro by jsou jeho tak jak také",
  hr: "i je u na se da su za od s ne kao to iz ali što bi sa koji",
};
const STOP_SETS = Object.fromEntries(
  Object.entries(STOP_WORDS).map(([lang, words]) => [lang, new Set(words.split(" "))]),
);

export const primary = (lang) => (lang || "").toLowerCase().split(/[-_]/)[0];
/**
 * Strips quotation marks and surrounding whitespace/dashes from a passage.
 * Quotes belong to the surrounding sentence, so they stay outside the lang span.
 */
const QUOTE_EDGES = /^[\s"'\u201E\u201C\u201D\u201A\u2018\u2019\u00AB\u00BB\u2039\u203A\u300C\u300D(\[]+|[\s"'\u201E\u201C\u201D\u201A\u2018\u2019\u00AB\u00BB\u2039\u203A\u300C\u300D)\]]+$/g;
export const trimQuotes = (text) => (text || "").replace(QUOTE_EDGES, "");

export const toBcp47 = (lang) => (lang || "").replace("_", "-");

/** "hu" -> "Hungarian" in the editor's own UI language. */
export const languageName = (code) => {
  if (!code) return "";
  try {
    const names = new Intl.DisplayNames([toBcp47(settings.lang.ui) || "en"], { type: "language" });
    return names.of(primary(code)) || code;
  } catch (e) {
    return code;
  }
};

export const pageLanguage = () => toBcp47(settings.lang.post || settings.lang.site);

/**
 * @return {{lang: string|null, confident: boolean, scores: Array}}
 */
export const detectLanguage = (text, { minWords = 3 } = {}) => {
  const words = (text || "").toLowerCase().match(/\p{L}+/gu) || [];
  if (words.length < minWords) return { lang: null, confident: false, scores: [] };

  // Count DISTINCT function words: a very frequent word shared by two languages
  // (Hungarian "a" = Czech "a") must not outweigh many different typical words.
  const distinct = new Set(words);
  const scores = Object.entries(STOP_SETS).map(([lang, set]) => {
    let score = 0;
    for (const w of distinct) if (set.has(w)) score += w.length === 1 ? 0.5 : 1;
    if (lang === "hu" && /[őűŐŰ]/.test(text)) score += 2;
    return [lang, score];
  });
  scores.sort((a, b) => b[1] - a[1]);
  const [[lang, top], [, second]] = scores;

  if (top === 0) return { lang: null, confident: false, scores };
  const confident =
    (top >= 2 && top >= second * 1.5) || (top >= 1 && second === 0 && words.length >= 6);
  return { lang: confident || top > second ? lang : null, confident, scores };
};

/**
 * Hungarian in a few words ("Nyitvatartás hétfőn"): too short for the counting
 * above to be sure, but its letters ő, ű and á give it away.
 */
const looksHungarian = (text, scores) => {
  const words = (text || "").toLowerCase().match(/\p{L}+/gu) || [];
  const marked = new Set(words.filter((w) => /[őűá]/.test(w))).size;
  const hu = scores.find(([lang]) => lang === "hu")?.[1] || 0;
  const others = Math.max(0, ...scores.filter(([lang]) => lang !== "hu").map(([, score]) => score));
  return marked > 0 && (words.length > 2 || marked > 1) && hu > 0 && hu >= others && (marked > 1 || others < 1);
};

/**
 * Language for generated text that becomes part of the content (link text,
 * heading, caption): the language the content is actually written in.
 * The page language wins unless the text reliably says otherwise
 * (e.g. site left on en-US while the post is Hungarian – PageLanguage warns).
 */
export const contentLanguageInfo = (sampleText) => {
  const page = pageLanguage();
  let detected = detectLanguage(sampleText, { minWords: 12 });
  if (!detected.confident) {
    const short = detectLanguage(sampleText, { minWords: 1 });
    if (looksHungarian(sampleText, short.scores)) detected = { lang: "hu", confident: true };
  }
  const overridden =
    !!(page && detected.confident && detected.lang && primary(detected.lang) !== primary(page));
  return {
    lang: overridden ? detected.lang : page || detected.lang || "",
    page,
    detected: detected.lang,
    // Single source of truth: the PageLanguage warning is shown exactly when
    // BEARS writes in another language than the configured one.
    overridden,
  };
};

export const contentLanguage = (sampleText) => contentLanguageInfo(sampleText).lang;

/** Closest explicit lang inside the editor canvas (block or ancestor block). */
export const elementLanguage = (element) => {
  let node = element;
  while (node && node.nodeType === 1) {
    if (node.classList?.contains("is-root-container")) break;
    const lang = node.getAttribute?.("lang");
    if (lang) return lang;
    node = node.parentElement;
  }
  return null;
};

/**
 * Resolve the output language for a generated text alternative.
 * @return {{lang: string|null, source: string, confident: boolean, warning: string|null}}
 */
export const resolveLanguage = ({ element = null, sampleText = "" } = {}) => {
  const detected = detectLanguage(sampleText, { minWords: 6 });
  const page = pageLanguage();
  const elementLang = element ? elementLanguage(element) : null;

  if (elementLang) {
    return { lang: elementLang, source: "element", confident: true, warning: null };
  }
  if (page) {
    // Explicit page language wins, but flag an obvious mismatch
    // (very common: site left on en-US while content is Hungarian).
    const mismatch =
      detected.confident && detected.lang && primary(detected.lang) !== primary(page);
    return {
      lang: page,
      source: "page",
      confident: !mismatch,
      warning: mismatch ? `page:${page}|content:${detected.lang}` : null,
    };
  }
  if (detected.confident) {
    return { lang: detected.lang, source: "detected", confident: true, warning: null };
  }
  return { lang: detected.lang, source: "unknown", confident: false, warning: "unknown" };
};

const SEGMENT_PATTERNS = [
  /„([^”]{8,})”/g, // Hungarian quotes
  /“([^”]{8,})”/g,
  /"([^"]{8,})"/g,
  /«([^»]{8,})»/g,
  /\(([^)]{12,})\)/g,
];

/**
 * Local pre-filter for R4: returns likely foreign-language segments of a text.
 * Short phrases (< 3 words) are not detected locally – they are mostly names
 * or loanwords that need no markup (WCAG 3.1.2 exceptions).
 */
export const findForeignSegments = (text, pageLang = pageLanguage()) => {
  const page = primary(pageLang);
  if (!text || !page) return [];

  const segments = new Set();
  text.split(/(?<=[.!?…])\s+/).forEach((sentence) => {
    segments.add(sentence.trim());
    // A sentence often switches language after a colon / dash / semicolon:
    // "Német nyelvű betegeinknek: Der Patient muss nüchtern … kommen."
    sentence.split(/\s*[:;]\s+|\s+[–—-]\s+/).forEach((part) => segments.add(part.trim()));
  });
  for (const re of SEGMENT_PATTERNS) {
    for (const m of text.matchAll(re)) segments.add(m[1].trim());
  }

  const hints = [];
  for (const segment of segments) {
    if (segment.split(/\s+/).length < 3) continue;
    const { lang, confident } = detectLanguage(segment);
    if (lang && confident && primary(lang) !== page) hints.push({ text: segment, lang });
  }

  // A sentence that only looks foreign because it CONTAINS a foreign quote:
  // keep the quote, drop the sentence unless the rest is foreign as well.
  return hints.filter((outer) => {
    const inner = hints.filter((h) => h !== outer && outer.text.includes(h.text));
    if (!inner.length) return true;
    const rest = inner.reduce((t, h) => t.replace(h.text, " "), outer.text);
    const r = detectLanguage(rest);
    return r.confident && r.lang === outer.lang;
  });
};

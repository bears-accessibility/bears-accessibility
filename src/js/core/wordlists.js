/**
 * Language-specific word lists for the 1.4 rules: generic titles, words that
 * mark a transcript, well-known abbreviations and sensory instructions.
 *
 * Languages: en, hu, de. Titles and transcript words fall back to English; the
 * sensory and reading level checks run only for these languages. Lists are
 * deliberately short and conservative: a missed case is better than a card
 * that is wrong (every rule using them also offers "This is not a problem here").
 */
import { primary } from "./language";

export const LIST_LANGUAGES = ["en", "hu", "de"];

/** Does the content language have its own word lists? */
export const hasLists = (lang) => LIST_LANGUAGES.includes(primary(lang));

/** Primary language code with a list, else "en". */
export const listLang = (lang) => {
  const p = primary(lang);
  return LIST_LANGUAGES.includes(p) ? p : "en";
};

/** Titles that say nothing about the page (compared case-insensitively, trimmed). */
export const GENERIC_TITLES = {
  en: ["untitled", "no title", "new post", "new page", "post", "page", "draft", "test", "test post", "test page", "hello world!", "hello world", "sample page", "title"],
  hu: ["névtelen", "cím nélkül", "új bejegyzés", "új oldal", "bejegyzés", "oldal", "piszkozat", "teszt", "teszt bejegyzés", "teszt oldal", "helló világ!", "hello világ!", "mintaoldal", "minta oldal", "cím"],
  de: ["unbenannt", "ohne titel", "neuer beitrag", "neue seite", "beitrag", "seite", "entwurf", "test", "testbeitrag", "testseite", "hallo welt!", "hallo welt", "beispielseite", "titel"],
};

/** Words that show a transcript is offered near audio. */
export const TRANSCRIPT_WORDS = {
  en: ["transcript", "transcription", "text version", "full text"],
  hu: ["átirat", "leirat", "szöveges változat", "szöveges verzió", "teljes szöveg"],
  de: ["transkript", "transkription", "abschrift", "textfassung", "textversion", "volltext", "mitschrift"],
};

/**
 * Abbreviations most readers know: not reported even without an explanation.
 * (WCAG 3.1.4 is AAA; reporting every PDF or URL would only add noise.)
 */
export const KNOWN_ABBREVIATIONS = new Set([
  "PDF", "URL", "HTML", "CSS", "PHP", "SQL", "USB", "PC", "TV", "DVD", "CD", "GPS", "SMS", "PIN", "ID",
  "OK", "FAQ", "CEO", "IT", "AI", "UK", "US", "USA", "EU", "UN", "NATO", "UNESCO", "DNA", "CV",
  "AM", "PM", "GB", "MB", "KB", "TB", "HD", "LED", "LCD", "IP", "API", "WWW", "VAT", "ÁFA", "EK",
  "MP3", "MP4", "JPG", "JPEG", "PNG", "GIF", "SVG", "RSS", "QR", "WC", "SOS", "VIP", "DIY", "PS",
  "WCAG", "ARIA", "WP",
  "PKW", "LKW", "MWST", "GMBH", "ZDF", "ARD", "ICE",
]);

/** Roman numerals are not abbreviations. */
export const isRomanNumeral = (token) => /^M{0,3}(CM|CD|D?C{0,3})(XC|XL|L?X{0,3})(IX|IV|V?I{0,3})$/.test(token);

/*
 * Sensory instructions (WCAG 1.3.3): an instruction that points at something
 * only by its color, shape, position or sound. Each pattern needs a pointing
 * verb or an interface noun next to the sensory word, so that "a green garden"
 * or "on the right track" is not reported.
 */
const EN_COLORS = "red|green|blue|yellow|orange|purple|pink|gr[ae]y|black|white|brown";
const EN_SHAPES = "round|square|circular|triangular|star-shaped";
const EN_THINGS = "button|link|box|icon|tab|arrow|field|area|panel|banner|text|word|words|section|menu|sign|symbol|bar";
const HU_COLORS = "piros|zöld|kék|sárga|narancssárga|lila|rózsaszín|szürke|fekete|fehér|barna";
const HU_THINGS = "gomb|gombot|gombra|gombbal|link|linket|linkre|doboz|dobozban|dobozt|ikon|ikonra|ikont|nyíl|nyílra|mező|mezőben|mezőbe|sáv|sávban|menü|menüben|szöveg|szöveget|jel|jelet|jelre";
// German: adjectives are inflected (grüne, grünen, grünes…), nouns may be compounds (Schaltfläche).
const DE_COLORS = "(?:rot|grün|blau|gelb|orange|lila|violett|rosa|grau|schwarz|weiß|weiss|braun)(?:e|en|em|er|es|n)?";
const DE_SHAPES = "(?:rund|eckig|quadratisch|dreieckig|sternförmig)(?:e|en|em|er|es)?";
const DE_THINGS = "Button|Buttons|Schaltfläche|Knopf|Knopfes|Link|Links|Kasten|Box|Feld|Feldes|Symbol|Icon|Pfeil|Leiste|Reiter|Tab|Menü|Bereich|Text|Spalte|Zeichen";

export const SENSORY_PATTERNS = {
  en: [
    new RegExp(`\\b(?:the|a)\\s+(?:${EN_COLORS})\\s+(?:${EN_THINGS})\\b`, "i"),
    new RegExp(`\\b(?:the|a)\\s+(?:${EN_SHAPES})\\s+(?:${EN_THINGS})\\b`, "i"),
    new RegExp(`\\b(?:${EN_THINGS})\\s+(?:on|to)\\s+the\\s+(?:left|right)\\b`, "i"),
    new RegExp(`\\b(?:on|in)\\s+the\\s+(?:left|right)(?:-hand)?\\s+(?:side|column|sidebar)\\b`, "i"),
    /\b(?:in|marked in|shown in|highlighted in)\s+(?:red|green|blue|yellow|orange|bold)\b/i,
    /\bwhen you hear (?:the|a)\s+(?:beep|tone|sound|signal)\b/i,
  ],
  hu: [
    new RegExp(`(?:^|[\\s(„])(?:a|az|egy)\\s+(?:${HU_COLORS})\\s+(?:${HU_THINGS})(?=$|[\\s.,;:!?)”])`, "i"),
    new RegExp(`(?:^|[\\s(„])(?:a|az|egy)\\s+(?:kerek|négyzet alakú|kör alakú|csillag alakú)\\s+(?:${HU_THINGS})(?=$|[\\s.,;:!?)”])`, "i"),
    /(?:^|[\s(„])(?:bal|jobb)\s+oldal(?:on|i|ra|t)(?=$|[\s.,;:!?)”])/i,
    /(?:^|[\s(„])(?:a\s+)?(?:bal|jobb)\s+(?:oszlopban|hasábban|sávban)(?=$|[\s.,;:!?)”])/i,
    /(?:^|[\s(„])(?:pirossal|zölddel|kékkel|sárgával|vastagon)\s+(?:jelölt|kiemelt|jelzett)(?=$|[\s.,;:!?)”])/i,
    /(?:^|[\s(„])amikor\s+(?:a|egy)\s+(?:sípszót|hangjelzést|csengőt)\s+hallja(?:d|sz)?(?=$|[\s.,;:!?)”])/i,
  ],
  de: [
    new RegExp(`(?:^|[\\s(„])(?:den|die|das|dem|der|einen|eine|ein|einem|im|am|beim|vom|zum)\\s+${DE_COLORS}\\s+(?:${DE_THINGS})(?=$|[\\s.,;:!?)“])`, "iu"),
    new RegExp(`(?:^|[\\s(„])(?:den|die|das|dem|der|einen|eine|ein|einem)\\s+${DE_SHAPES}\\s+(?:${DE_THINGS})(?=$|[\\s.,;:!?)“])`, "iu"),
    /(?:^|[\s(„])(?:auf\s+der|in\s+der)\s+(?:linken|rechten)\s+(?:seite|spalte|leiste)(?=$|[\s.,;:!?)“])/iu,
    /(?:^|[\s(„])(?:links|rechts)\s+(?:oben|unten|daneben)(?=$|[\s.,;:!?)“])/iu,
    /(?:^|[\s(„])(?:den|die|das|dem|der)\s+(?:linken|rechten)\s+(?:Button|Schaltfläche|Kasten|Box|Feld|Spalte|Link|Bereich)(?=$|[\s.,;:!?)“])/iu,
    /(?:^|[\s(„])(?:rot|grün|blau|gelb|fett)\s+(?:markiert|hervorgehoben|gekennzeichnet)(?=$|[\s.,;:!?)“])/iu,
    /(?:^|[\s(„])wenn\s+(?:du|sie)\s+(?:den|einen)\s+(?:piepton|signalton|ton)\s+hör(?:st|en)(?=$|[\s.,;:!?)“])/iu,
  ],
};

/** Every sensory phrase in the text, in reading order. */
export const findSensoryPhrases = (text, lang) => {
  if (!hasLists(lang)) return [];
  const found = [];
  for (const re of SENSORY_PATTERNS[listLang(lang)]) {
    for (const m of String(text || "").matchAll(new RegExp(re.source, `${re.flags}g`))) {
      const phrase = m[0].trim().replace(/^[(„]/, "");
      if (!found.some((f) => f.phrase === phrase)) found.push({ phrase, index: m.index });
    }
  }
  return found.sort((a, b) => a.index - b.index).map((f) => f.phrase);
};

/** First sensory phrase in the text, or null. */
export const findSensoryPhrase = (text, lang) => findSensoryPhrases(text, lang)[0] || null;

/* A sentence that also NAMES the thing is fine: the position or color may
 * stay as extra help ("the green Register button", "the box labeled Details,
 * on the right", „a jobb oldali, Alma feliratú gombra"). */
const NOT_A_NAME = new RegExp(
  `^(?:${HU_COLORS}|${EN_COLORS}|bal|jobb|oldali|oldalon|kerek|színű|alakú|nagy|kis|kicsi|a|az|egy)$`,
  "i",
);
const DE_NAMED = /\b(?:mit\s+der\s+aufschrift|beschriftet\s+mit|namens|mit\s+dem\s+titel|mit\s+dem\s+text)\s+[\p{L}\d]/iu;
const QUOTED_NAME = /[„“"«][^„“”"«»]{1,60}[”"»“]/;
const HU_NAMED = /(\p{L}[\p{L}-]*)\s*,?\s+(?:feliratú|feliratos|nevű|című|szövegű)(?=$|[\s.,;:!?)”])/giu;
const HU_CAPITAL_THING = /(?<!^|[.!?]\s)\p{Lu}\p{Ll}[\p{L}-]*(?:\s+[\p{L}-]+){0,2}\s+(?:gomb|link|doboz|ikon|menü|mező|fül|sáv|panel)\p{L}*/u;
const EN_NAMED = /\b(?:labeled|labelled|named|called|titled|that says)\s+(?!in\b|on\b|the\b)[\p{L}\d]/iu;
const EN_CAPITAL_THING = /(?<!^|[.!?]\s)\b[A-Z][\w'-]*(?:\s+[\w'-]+){0,2}\s+(?:button|link|tab|box|icon|menu|field|panel|section)\b/;

export const namesTheThing = (sentence, lang) => {
  const s = String(sentence || "");
  if (QUOTED_NAME.test(s)) return true;
  if (listLang(lang) === "hu") {
    for (const m of s.matchAll(HU_NAMED)) if (!NOT_A_NAME.test(m[1])) return true;
    return HU_CAPITAL_THING.test(s);
  }
  if (listLang(lang) === "de") {
    // German capitalizes every noun, so a capital word alone is not a name: only quotes or "mit der Aufschrift".
    return DE_NAMED.test(s);
  }
  return EN_NAMED.test(s) || EN_CAPITAL_THING.test(s);
};

/*
 * Naming the thing a sensory phrase points at: BEARS adds the name the
 * author gives, in quotes, right before the noun, and keeps the color or
 * position ("a zöld gombra" → "a zöld „Jelentkezés” gombra", "the box on the
 * right" → "the “Details” box on the right").
 */
const HU_NOUN = /(?:^|\s)((?:gomb|link|doboz|ikon|nyíl|mező|sáv|menü|szöveg|jel)\p{L}*)$/u;
const EN_NOUN_END = /\s((?:button|link|box|icon|tab|arrow|field|area|panel|banner|text|word|words|section|menu|sign|symbol|bar))$/i;
const EN_NOUN_START = /^((?:button|link|box|icon|tab|arrow|field|area|panel|banner|text|word|words|section|menu|sign|symbol|bar))\s+(?:on|to)\s/i;
const DE_NOUN = new RegExp(`\\s(${DE_THINGS})$`, "iu");

/** "button", "link" or "other": what kind of thing the phrase names; null when it names none. */
export const sensoryThing = (phrase, lang) => {
  const p = String(phrase || "").trim();
  let noun = null;
  if (listLang(lang) === "hu") {
    noun = p.match(HU_NOUN)?.[1] || (/oldali$/i.test(p) ? "?" : null);
  } else if (listLang(lang) === "de") {
    noun = p.match(DE_NOUN)?.[1] || null;
  } else {
    noun = p.match(EN_NOUN_END)?.[1] || p.match(EN_NOUN_START)?.[1] || null;
  }
  if (!noun) return null;
  if (/^(?:gomb|button|schaltfläche|knopf)/i.test(noun)) return "button";
  if (/^link/i.test(noun)) return "link";
  return "other";
};

/**
 * The sentence with the name added, or null when the phrase names no thing
 * (e.g. "on the right side", „jobb oldalon"): then the sentence is rewritten.
 */
export const withName = (sentence, phrase, name, lang) => {
  const s = String(sentence || "");
  const p = String(phrase || "").trim();
  const n = String(name || "").trim().replace(/^[„“"«]+|[”"»“]+$/g, "");
  const at = s.indexOf(p);
  if (!n || at < 0) return null;
  const hu = listLang(lang) === "hu";
  const de = listLang(lang) === "de";
  const quoted = hu ? `„${n}”` : de ? `„${n}“` : `“${n}”`;
  let next = null;
  if (de) {
    const m = p.match(DE_NOUN);
    if (m) next = `${p.slice(0, p.length - m[1].length)}${quoted}-${m[1]}`; // „Anmelden“-Button
  } else if (hu) {
    const m = p.match(HU_NOUN);
    if (m) {
      const cut = p.length - m[1].length;
      next = `${p.slice(0, cut)}${quoted} ${p.slice(cut)}`;
    } else if (/oldali$/i.test(p)) {
      next = `${p} ${quoted}`; // „a jobb oldali „Részletek” dobozban"
    }
  } else {
    const end = p.match(EN_NOUN_END);
    const start = p.match(EN_NOUN_START);
    if (end) next = `${p.slice(0, p.length - end[1].length)}${quoted} ${end[1]}`;
    else if (start) next = `${quoted} ${p}`;
  }
  return next === null ? null : s.slice(0, at) + next + s.slice(at + p.length);
};

const COLOR_WORD = new RegExp(`(?:${EN_COLORS}|${HU_COLORS}|rot|grün|blau|gelb|grau|schwarz|weiß|braun|lila|rosa)`, "i");
const POSITION_WORD = /right|left|top|bottom|above|below|side|corner|jobb|bal|oldal|fent|lent|felül|alul|alatt|fölött|felett|sarok|sarkában|links|rechts|oben|unten|seite|spalte|ecke/i;

/** Does the phrase point by "color", "position" or something else ("look": shape, size, sound)? */
export const sensoryKind = (phrase) =>
  COLOR_WORD.test(phrase) ? "color" : POSITION_WORD.test(phrase) ? "position" : "look";

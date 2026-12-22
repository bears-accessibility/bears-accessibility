/**
 * Local (free, instant) link analysis – the pre-filter of R2.
 * Only links that fail here, or are too short to judge, are sent to the AI.
 */
import { getRichTextLocations, hash, normalizeWs, parseHtml, toPlainText } from "./text";

/** Generic link texts (normalized, lower case). Extend per language. */
export const GENERIC_LINK_TEXTS = new Set([
  // hu
  "ide", "itt", "kattints", "kattints ide", "kattintson", "kattintson ide",
  "ide kattintva", "ide kattintson", "katt", "tovább", "tovább olvasom",
  "tovább olvasok", "olvass tovább", "olvasson tovább", "bővebben", "részletek",
  "részletesen", "további információ", "további információk", "több", "több info",
  "link", "ez a link", "ezen a linken", "letöltés", "letöltöm", "megnézem",
  "megtekintés", "itt olvasható", "itt érhető el", "info", "infó",
  // en
  "click", "click here", "here", "read more", "more", "learn more", "more info",
  "more information", "details", "this link", "download", "continue",
  "continue reading", "see more", "go", "this page", "website",
  // de
  "hier", "mehr", "weiterlesen", "mehr erfahren", "klicken sie hier", "hier klicken",
  "klick hier", "klicke hier", "mehr lesen", "mehr dazu", "mehr infos", "weiter", "zum artikel",
  "dieser link", "herunterladen", "details ansehen", "mehr anzeigen",
]);

const FILE_RE = /\.(pdf|docx?|xlsx?|pptx?|odt|ods|odp|zip|rtf)(?:[?#].*)?$/i;
/**
 * "(opens in a new tab)" in the CONTENT language: this text goes into the page,
 * so it must not follow the editor's UI language. Unknown languages: English.
 */
export const NEW_TAB_NOTE = {
  en: "opens in a new tab",
  hu: "új lapon nyílik",
  de: "öffnet in neuem Tab",
  fr: "s’ouvre dans un nouvel onglet",
  es: "se abre en una pestaña nueva",
  it: "si apre in una nuova scheda",
  pt: "abre numa nova aba",
  nl: "opent in een nieuw tabblad",
  pl: "otwiera się w nowej karcie",
  cs: "otevře se na nové kartě",
  sk: "otvorí sa na novej karte",
  ro: "se deschide într-o filă nouă",
  hr: "otvara se u novoj kartici",
  sl: "odpre se v novem zavihku",
};

export const newTabNote = (lang) => NEW_TAB_NOTE[String(lang || "").toLowerCase().split(/[-_]/)[0]] || NEW_TAB_NOTE.en;

const NEW_TAB_TEXT_RE = new RegExp(
  `(új ablak|new window|neuem fenster|${Object.values(NEW_TAB_NOTE)
    .map((t) => t.split(" ").slice(-2).join(" ").replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))
    .join("|")}|új lap|new tab|neuen tab)`,
  "i",
);
const URL_TEXT_RE = /^(https?:\/\/|www\.)\S+$/i;

export const normalizeLinkText = (text) =>
  normalizeWs(text).toLowerCase().replace(/^[\s"'„”»«(]+|[\s"'„”»«).:!?…→›>]+$/g, "");

/**
 * All links of a block.
 * @return {Array<{id, clientId, path, index, kind, text, href, target, title, aria_label, hasImage, sentence, hash}>}
 */
export const extractLinks = (block) => {
  const out = [];

  if (block.name === "core/button") {
    const text = toPlainText(block.attributes?.text);
    const href = block.attributes?.url || "";
    if (href || text) {
      out.push({
        id: `${block.clientId}|button`,
        clientId: block.clientId,
        path: ["text"],
        index: -1,
        kind: "button",
        text,
        href,
        target: block.attributes?.linkTarget || "",
        title: block.attributes?.title || "",
        aria_label: "",
        hasImage: false,
        sentence: text,
        before: "",
        after: "",
      });
    }
  }

  for (const { path, html } of getRichTextLocations(block)) {
    if (!html.includes("<a")) continue;
    const body = parseHtml(html);
    const fullText = normalizeWs(body.textContent);
    body.querySelectorAll("a").forEach((a, index) => {
      const text = normalizeWs(a.textContent);
      // Plain text of the rich text before / after this link (for previews
      // and for telling the AI exactly where the link sits).
      const range = body.ownerDocument.createRange();
      range.setStart(body, 0);
      range.setEndBefore(a);
      const before = range.toString().replace(/[\s\u00a0]+/g, " ").replace(/^ /, "");
      range.setStartAfter(a);
      range.setEnd(body, body.childNodes.length);
      const after = range.toString().replace(/[\s\u00a0]+/g, " ").replace(/ $/, "");
      out.push({
        before,
        after,
        id: `${block.clientId}|${path.join(".")}|${index}`,
        clientId: block.clientId,
        path,
        index,
        kind: "richtext",
        text,
        href: a.getAttribute("href") || "",
        target: a.getAttribute("target") || "",
        title: a.getAttribute("title") || "",
        aria_label: a.getAttribute("aria-label") || "",
        hasImage: !!a.querySelector("img[alt]:not([alt=''])"),
        sentence: sentenceAround(fullText, text),
      });
    });
  }

  return out.map((l) => ({ ...l, hash: hash([l.text, l.href, l.sentence]) }));
};

const sentenceAround = (fullText, linkText, radius = 220) => {
  const i = fullText.indexOf(linkText);
  if (i < 0) return fullText.slice(0, radius * 2);
  return fullText.slice(Math.max(0, i - radius), i + linkText.length + radius);
};

/**
 * Classify one link. `textIndex` maps normalized text -> Set(href) for the page.
 * @return {null|{hint, certain}} certain=true: no AI needed to know it is a problem.
 */
export const classifyLink = (link, textIndex) => {
  const norm = normalizeLinkText(link.text);
  const accessibleName = link.aria_label || link.text || (link.hasImage ? "img" : "");

  if (!accessibleName.trim()) return { hint: "empty", certain: true };
  if (link.aria_label) return null; // author supplied an explicit accessible name
  if (URL_TEXT_RE.test(link.text) || (link.href && link.text === link.href))
    return { hint: "url", certain: true };
  if (GENERIC_LINK_TEXTS.has(norm)) return { hint: "generic", certain: true };
  if (norm && textIndex?.get(norm)?.size > 1) return { hint: "duplicate", certain: true };
  if (FILE_RE.test(link.href) && !new RegExp(link.href.match(FILE_RE)[1], "i").test(link.text))
    return { hint: "file", certain: true };
  if (link.target === "_blank" && !NEW_TAB_TEXT_RE.test(link.text))
    return { hint: "new_tab", certain: true };
  if (norm.split(" ").length <= 2 && norm.length < 25) return { hint: "short", certain: false };
  return null;
};

/** normalized text -> Set of hrefs, over the whole document. */
export const buildLinkTextIndex = (links) => {
  const index = new Map();
  for (const l of links) {
    const norm = normalizeLinkText(l.text);
    if (!norm) continue;
    if (!index.has(norm)) index.set(norm, new Set());
    index.get(norm).add((l.href || "").replace(/\/$/, ""));
  }
  return index;
};

export const fileTypeOf = (href) => (href.match(FILE_RE)?.[1] || "").toUpperCase();

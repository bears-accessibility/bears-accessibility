/**
 * Where sentences end in plain text. Fixes that replace "the sentence" rely on
 * this: a boundary that is wrong duplicates or loses words.
 */

/** Footnote numbers are masked with this invisible character (see links.js). */
export const HIDDEN = "\u2063";

/** Titles and abbreviations that are written before the word they belong to. */
const ABBREVIATIONS = new Set(
  (
    "dr prof mr mrs ms st jr sr vs approx ca " + // en
    "ifj id özv pl ill kb sz " + // hu
    "hr fr nr dipl ing mag str bzw vgl ggf inkl exkl evtl" // de
  ).split(" "),
);

/** The exclusive end index of every sentence that has a real ending. */
export const sentenceEnds = (text) => {
  const value = String(text || "");
  const ends = [];
  const terminator = /[.!?…]+["”’»)\]]*/g;
  let match;
  while ((match = terminator.exec(value))) {
    const end = match.index + match[0].length;
    const rest = value.slice(end).split(HIDDEN).join("");
    if (rest && !/^\s/.test(rest)) continue;
    const next = rest.trimStart().replace(/^[„"“'‘«(\[]+/, "");
    // A sentence does not go on in lower case.
    if (/^\p{Ll}/u.test(next)) continue;
    if (next && match[0] === ".") {
      const word = /([\p{L}\p{N}]+)$/u.exec(value.slice(0, match.index))?.[1] || "";
      // An ordinal or a date ("7. December"), an initial ("J. Smith", "z. B.")
      // or a title ("Dr. Kovács").
      if (/^\d{1,2}$/.test(word) || /^\p{L}$/u.test(word) || ABBREVIATIONS.has(word.toLowerCase())) continue;
    }
    ends.push(end);
  }
  return ends;
};

export const splitSentences = (text) => {
  const value = String(text || "").replace(/\s+/g, " ");
  const out = [];
  let from = 0;
  for (const end of sentenceEnds(value)) {
    out.push(value.slice(from, end));
    from = end;
  }
  out.push(value.slice(from));
  return out.map((s) => s.trim()).filter((s) => /\p{L}/u.test(s));
};

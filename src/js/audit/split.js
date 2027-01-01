import { splitSentences } from "../core/sentences";

/** Most characters of one passage the language check reads (server: 1500). */
const PART_CHARS = 1400;

/** A long text as several items, cut between sentences: "id#0", "id#1" … */
export const splitForCheck = (item) => {
  if (item.text.length <= PART_CHARS) return [item];
  const parts = [];
  let part = "";
  for (let sentence of splitSentences(item.text)) {
    while (sentence.length > PART_CHARS) {
      const space = sentence.lastIndexOf(" ", PART_CHARS);
      const cut = space > 0 ? space : PART_CHARS;
      if (part) parts.push(part);
      part = "";
      parts.push(sentence.slice(0, cut));
      sentence = sentence.slice(cut).trim();
    }
    if (part && part.length + sentence.length + 1 > PART_CHARS) {
      parts.push(part);
      part = "";
    }
    part = part ? `${part} ${sentence}` : sentence;
  }
  if (part) parts.push(part);
  return parts.map((text, i) => ({
    ...item,
    id: `${item.id}#${i}`,
    text,
    hints: (item.hints || []).filter((h) => text.includes(h.text)),
  }));
};

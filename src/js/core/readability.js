/**
 * Reading level (WCAG 3.1.5, AAA): rough text statistics, no AI.
 *
 * English uses the Flesch reading ease (0–100, below ~30 is "very hard").
 * Hungarian has no validated formula, so there only sentence length and the
 * share of very long words are used. The result is a suggestion, never an
 * error: the author decides.
 */
import { primary } from "./language";

const VOWELS = /[aeiouyáéíóöőúüűäàâæèêëìîïòôœùûÿ]+/gi;

export const splitSentences = (text) =>
  String(text || "")
    .replace(/\s+/g, " ")
    .split(/(?<=[.!?…])\s+(?=[„"“(]?\p{Lu})/u)
    .map((s) => s.trim())
    .filter((s) => /\p{L}/u.test(s));

export const words = (text) => String(text || "").match(/[\p{L}\p{N}][\p{L}\p{N}'’-]*/gu) || [];

export const syllables = (word) => Math.max(1, (word.toLowerCase().match(VOWELS) || []).length);

/** Statistics of a text: sentences, words, averages and a 0–100 ease score (null where none fits). */
export const readability = (text, lang = "en") => {
  const sentences = splitSentences(text);
  const allWords = words(text);
  const wordCount = allWords.length;
  if (!sentences.length || !wordCount) return null;

  const sentenceLengths = sentences.map((s) => words(s).length);
  const asl = wordCount / sentences.length; // average sentence length (words)
  const asw = allWords.reduce((n, w) => n + syllables(w), 0) / wordCount; // syllables per word
  const longWordShare = allWords.filter((w) => w.length >= 13).length / wordCount;

  let ease = null;
  switch (primary(lang)) {
    case "en":
      ease = 206.835 - 1.015 * asl - 84.6 * asw;
      break;
    default:
      ease = null;
  }

  return {
    sentences: sentences.length,
    words: wordCount,
    averageSentence: asl,
    longestSentence: Math.max(...sentenceLengths),
    longWordShare,
    ease: ease === null ? null : Math.max(0, Math.min(100, ease)),
  };
};

/**
 * Is the text hard to read? Needs at least 40 words, so short notes are never
 * reported. Thresholds are conservative to keep false alarms rare.
 */
export const isHardToRead = (stats) => {
  if (!stats || stats.words < 40) return false;
  if (stats.ease !== null) return stats.ease < 30 || stats.averageSentence > 30;
  return stats.averageSentence > 25 || (stats.averageSentence > 18 && stats.longWordShare > 0.15);
};

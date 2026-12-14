/**
 * "of N" for the issue position, read aloud by screen readers.
 *
 * Hungarian needs the article (a/az) and the suffix (-ból/-ből) to agree with
 * how the number is pronounced: "a 7-ből" (hétből), "a 8-ból" (nyolcból),
 * "az 5-ből" (ötből). Other languages get the bare number and put it into
 * their translation of "Issue %1$d of %2$s".
 *
 * Pure function (no WordPress imports) so it can be unit-tested.
 */

// Suffix by the last spoken word of the number.
const huSuffix = (n) => {
  const units = n % 10;
  if (units) return [3, 6, 8].includes(units) ? "ból" : "ből"; // három, hat, nyolc
  const tens = Math.floor(n / 10) % 10;
  if (tens) return [2, 3, 6, 8].includes(tens) ? "ból" : "ből"; // húsz, harminc, hatvan, nyolcvan
  const hundreds = Math.floor(n / 100) % 10;
  if (hundreds) return "ból"; // száz
  return "ből"; // ezer
};

// Article by the first spoken word: egy, öt, ötven, ötszáz, ezer start with a vowel.
const huArticle = (n) => {
  if (n === 1) return "az";
  if (n >= 1000 && n < 2000) return "az"; // ezer
  const lead = String(n)[0];
  if (lead === "5" && n !== 5 && String(n).length >= 2) return "az"; // ötven, ötszáz…
  if (n === 5) return "az";
  return "a";
};

export const countPhrase = (n, locale = "") =>
  /^hu/i.test(locale) ? `${huArticle(n)} ${n}-${huSuffix(n)}` : String(n);

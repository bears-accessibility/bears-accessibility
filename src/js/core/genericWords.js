/**
 * Generic words that never describe an image or a section, in several
 * content languages. Matching is on the whole (normalized) text only, so
 * "Logo of the city library" is fine but "Logo" is not.
 */

/** Lower-case, trim, drop surrounding punctuation and collapse spaces. */
export const normalizeWords = (text) =>
  (text || "")
    .toLowerCase()
    .replace(/[\s ]+/g, " ")
    .replace(/^[\s"'“”„«»‹›()[\]{}:;,.!?…\-–—]+|[\s"'“”„«»‹›()[\]{}:;,.!?…\-–—]+$/g, "")
    .trim();

export const GENERIC_ALT_WORDS = new Set([
  // en
  "image", "img", "picture", "pic", "photo", "photograph", "graphic", "graphics", "logo", "icon",
  "banner", "untitled", "placeholder", "spacer", "thumbnail", "screenshot", "illustration", "decoration",
  // hu
  "kép", "fotó", "fénykép", "ábra", "grafika", "ikon", "logó", "bélyegkép", "képernyőkép", "illusztráció", "dekoráció",
  // de
  "bild", "foto", "grafik", "symbol", "abbildung", "illustration", "platzhalter",
  // fr
  "photo", "icône", "illustration", "vignette",
  // es
  "imagen", "fotografía", "icono", "ilustración",
  // it
  "immagine", "fotografia", "icona", "illustrazione",
  // pl
  "obraz", "obrazek", "zdjęcie", "ikona", "grafika",
  // nl
  "afbeelding", "plaatje", "pictogram",
  // cs / sk
  "obrázek", "obrázok", "fotka", "ikona",
]);

export const GENERIC_HEADINGS = new Set([
  // en
  "other", "others", "misc", "miscellaneous", "more", "more info", "more information", "details",
  "info", "information", "general", "various", "untitled", "heading", "title", "section", "new heading",
  // hu
  "egyéb", "továbbiak", "további", "további információ", "részletek", "információ", "információk",
  "infó", "általános", "vegyes", "cím", "címsor", "szakasz",
  // de
  "sonstiges", "weiteres", "mehr", "mehr infos", "infos", "informationen", "allgemeines", "verschiedenes", "überschrift",
  // fr
  "autres", "divers", "plus", "détails", "infos", "informations", "général", "titre",
  // es
  "otros", "varios", "más", "detalles", "información", "general", "título",
  // it
  "altro", "varie", "dettagli", "informazioni", "generale", "titolo",
  // pl
  "inne", "różne", "więcej", "szczegóły", "informacje", "ogólne",
  // nl
  "overig", "overige", "diversen", "meer", "informatie", "algemeen",
]);

export const isGenericAlt = (text) => GENERIC_ALT_WORDS.has(normalizeWords(text));
export const isGenericHeading = (text) => GENERIC_HEADINGS.has(normalizeWords(text));

/** Names that cameras, phones and screenshot tools give their pictures. */
const DEVICE_NAMES = [
  /^(img|dsc|image|screenshot)[_\-\s]?\d[\d_\-\s().:]*$/i,
  /^(img|dsc|image|screenshot)[_\-]\d\S*$/i,
  /^(_mg|mvi|gopr|dscn|dscf|dji|pxl|mvimg|sam|cimg)[_\-]?\d{3,}\S*$/i,
  /^p\d{7}$/i, // Panasonic, Olympus
  /^\d{8}[_\-]\d{4,6}\S*$/, // 20240512_101010
  /^(screen ?shot|screenshot|képernyőkép|képernyőfotó|bildschirmfoto|bildschirmaufnahme)[\s_\-]+\d{4}[\d\s_\-().:,]*((at|um)[\d\s.:]*)?$/i,
  /^whatsapp[\s_\-]?(image|video|kép|bild)[\s_\-]\d{4}\D/i,
];

/**
 * Is the whole text a file name ("IMG_2041.jpg", "DSC 0042")? A sentence that
 * merely starts like one ("Image 3 shows the pond") is not.
 */
export const isFileNameText = (text) => {
  const value = (text || "").trim();
  return /\.(jpe?g|png|gif|webp|avif|svg)$/i.test(value) || DEVICE_NAMES.some((re) => re.test(value));
};

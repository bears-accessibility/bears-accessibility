import { contentLanguage } from "../core/language";
import { splitForCheck } from "./split";
import { collectLinkItems, collectHeadingItems, collectLanguageItems, collectTableItems } from "./collectors";
import { collectAltItems } from "./altItems";

/* ---------- registry used by the audit panel ---------- */

// batch: most items of one request, as many as the server takes.
export const AUDITS = {
  links: { task: "audit-links", collect: collectLinkItems, batch: 80 },
  headings: { task: "audit-headings", collect: collectHeadingItems, batch: 80 },
  language: { task: "audit-language", collect: collectLanguageItems, batch: 60, parts: splitForCheck },
  tables: { task: "audit-tables", collect: collectTableItems, batch: 30 },
  // Images go with the request, so only a few at a time.
  alts: { task: "audit-alts", collect: collectAltItems, batch: 6 },
};

export const auditPayload = (doc, items) => ({
  items,
  lang: contentLanguage(doc.docText()),
  post_title: doc.postTitle,
});

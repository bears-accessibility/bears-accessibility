import { contentLanguage } from "../core/language";
import { collectLinkItems, collectHeadingItems, collectLanguageItems, collectTableItems } from "./collectors";
import { collectAltItems } from "./altItems";

/* ---------- registry used by the audit panel ---------- */

export const AUDITS = {
  links: { task: "audit-links", collect: collectLinkItems },
  headings: { task: "audit-headings", collect: collectHeadingItems },
  language: { task: "audit-language", collect: collectLanguageItems },
  tables: { task: "audit-tables", collect: collectTableItems },
  // Images go with the request, so only a few at a time.
  alts: { task: "audit-alts", collect: collectAltItems, batch: 6 },
};

export const auditPayload = (doc, items) => ({
  items,
  lang: contentLanguage(doc.docText()),
  post_title: doc.postTitle,
});

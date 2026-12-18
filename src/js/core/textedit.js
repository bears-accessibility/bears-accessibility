/**
 * Small, safe edits of rich text HTML for the 1.4 rules: replace a piece of
 * plain text inside ONE text node, leaving links and formatting untouched.
 * If the text crosses a tag (e.g. half of it is bold), nothing is changed and
 * null is returned – the card then asks the editor to change it by hand.
 */
const walkText = (root, visit) => {
  const walker = root.ownerDocument.createTreeWalker(root, 4 /* NodeFilter.SHOW_TEXT */);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    if (visit(node) === false) return;
  }
};

const parse = (html) => {
  const doc = new DOMParser().parseFromString(`<body>${html || ""}</body>`, "text/html");
  return doc.body;
};

/**
 * Replaces the first occurrence of `from` (plain text) with `to`.
 * `matchWord` only matches it as a whole word (for abbreviations).
 */
export const replaceTextOnce = (html, from, to, { matchWord = false } = {}) => {
  if (!from) return null;
  const body = parse(html);
  const escaped = from.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const re = matchWord ? new RegExp(`(^|[^\\p{L}\\p{N}])${escaped}(?=$|[^\\p{L}\\p{N}])`, "u") : new RegExp(escaped);
  let done = false;
  walkText(body, (node) => {
    const m = re.exec(node.nodeValue);
    if (!m) return true;
    const start = m.index + (matchWord ? m[1].length : 0);
    node.nodeValue = node.nodeValue.slice(0, start) + to + node.nodeValue.slice(start + from.length);
    done = true;
    return false;
  });
  return done ? body.innerHTML : null;
};

/** True if the HTML holds only text (no links, formatting or other tags). */
export const isPlainHtml = (html) => !/<[a-z]/i.test(String(html || "").replace(/<br\s*\/?>/gi, ""));

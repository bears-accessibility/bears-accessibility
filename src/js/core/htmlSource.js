/**
 * Custom HTML as a block source.
 *
 * The rules work on blocks ({ clientId, name, attributes }). This module reads
 * the elements of a Custom HTML block as such blocks, so that the same checks
 * and fixes apply, and writes changed attributes back into the HTML.
 */
import { parseHtml, rawBlockHtml } from "./text";
import { DECORATIVE_ATTR } from "./attributeNames";
import { restyleRun, styledRuns } from "./inlineRuns";

const SEPARATOR = "~";
const SKIPPED = /^(script|style|template|noscript|iframe|svg|object|canvas|select|textarea)$/;
const INLINE = /^(a|abbr|b|bdi|bdo|br|button|cite|code|data|dfn|em|i|img|input|kbd|label|mark|q|s|samp|small|span|strong|sub|sup|time|u|var|wbr)$/;

/** Virtual clientId -> where the element is. Filled by expandHtmlBlock(). */
const refs = new Map();
const cache = new WeakMap();
/** Host clientId -> the elements of its last reading, to keep their ids. */
const known = new Map();
let nextNumber = 0;

export const isVirtualId = (clientId) => String(clientId).includes(SEPARATOR);
/** The real block behind a clientId. */
export const hostIdOf = (clientId) => String(clientId).split(SEPARATOR)[0];
export const refOf = (clientId) => refs.get(clientId) || null;

const tagOf = (el) => el.tagName.toLowerCase();
const attributeList = (el) => [...el.attributes].map((a) => [a.name, a.value]);

const elementAt = (body, path) => path.reduce((node, i) => node?.children[i], body);

/** WordPress' own "decorative" attribute of the Image block, where it has one. */
const coreDecorativeAttr = () =>
  Object.keys(window.wp?.blocks?.getBlockType?.("core/image")?.attributes || {}).find(
    (k) => /decorativ/i.test(k) && k !== DECORATIVE_ATTR,
  ) || null;

export const BUTTON_SELECTOR =
  "a.wp-block-button__link, a[style*='background'], button, input[type='button'], input[type='submit']";

const JUSTIFY_CLASS = "has-text-align-justify";

const styleOf = (el) => {
  const typography = {};
  if (el.style.fontSize) typography.fontSize = el.style.fontSize;
  if (el.style.textAlign) typography.textAlign = el.style.textAlign;
  else if (el.classList.contains(JUSTIFY_CLASS)) typography.textAlign = "justify";
  if (el.style.textDecorationLine || el.style.textDecoration) {
    typography.textDecoration = el.style.textDecorationLine || el.style.textDecoration;
  }
  return Object.keys(typography).length ? { style: { typography } } : {};
};

const decorativeFlag = (on) => {
  const core = coreDecorativeAttr();
  return on ? { [core || DECORATIVE_ATTR]: true } : {};
};

const imageAttributes = (img) => {
  const figure = img.closest("figure");
  const caption = figure?.querySelector("figcaption");
  const link = img.closest("a");
  const id = /(?:^|\s)wp-image-(\d+)/.exec(img.getAttribute("class") || "")?.[1];
  const src = img.getAttribute("src") || "";
  return {
    url: src,
    alt: img.getAttribute("alt") || "",
    ...(caption ? { caption: caption.innerHTML.trim() } : {}),
    ...(link ? { href: link.getAttribute("href") || "" } : {}),
    ...(id ? { id: Number(id) } : {}),
    // alt="" is how HTML marks an image as decorative; a missing alt does not.
    ...decorativeFlag(img.getAttribute("alt") === ""),
  };
};

const mediaAttributes = (el) => ({
  src: el.getAttribute("src") || el.querySelector("source")?.getAttribute("src") || "",
  autoplay: el.hasAttribute("autoplay"),
  loop: el.hasAttribute("loop"),
  muted: el.hasAttribute("muted"),
  controls: el.hasAttribute("controls"),
  poster: el.getAttribute("poster") || undefined,
  tracks: [...el.querySelectorAll("track")].map((t) => ({
    kind: t.getAttribute("kind") || "subtitles",
    src: t.getAttribute("src") || "",
    srclang: t.getAttribute("srclang") || "",
    label: t.getAttribute("label") || "",
  })),
});

const readRows = (rows) =>
  rows.map((tr) => ({
    cells: [...tr.cells].map((cell) => ({
      content: cell.innerHTML.trim(),
      tag: tagOf(cell),
      ...(cell.getAttribute("scope") ? { scope: cell.getAttribute("scope") } : {}),
      htmlAttributes: attributeList(cell),
    })),
  }));

const tableAttributes = (table) => ({
  head: readRows([...(table.tHead?.rows || [])]),
  body: readRows([...table.tBodies].flatMap((body) => [...body.rows])),
  foot: readRows([...(table.tFoot?.rows || [])]),
  caption: (table.caption || table.closest("figure")?.querySelector("figcaption"))?.innerHTML.trim() || "",
});

const isEmptyParagraph = (el) =>
  tagOf(el) === "p" && !el.textContent.trim() && [...el.children].every((child) => tagOf(child) === "br");

/** Text of its own: no element inside that would be checked separately. */
const isTextElement = (el) =>
  (!!el.textContent.trim() || !!el.querySelector("a")) &&
  [...el.querySelectorAll("*")].every((child) => INLINE.test(tagOf(child)));

/** Elements of the HTML as { name, attributes, path, tag, kind }, in document order. */
export const readElements = (html) => {
  const out = [];
  const body = parseHtml(html);
  const add = (el, path, name, kind, attributes) => out.push({ name, kind, path, tag: tagOf(el), html: el.outerHTML, attributes });
  const images = (el, path) =>
    [...el.children].forEach((child, i) => {
      if (tagOf(child) === "img") add(child, [...path, i], "core/image", "image", imageAttributes(child));
      else if (!SKIPPED.test(tagOf(child))) images(child, [...path, i]);
    });
  const visit = (el, path) => {
    const tag = tagOf(el);
    if (SKIPPED.test(tag) || el.getAttribute("aria-hidden") === "true" || el.hidden) return;
    const heading = /^h([1-6])$/.exec(tag);
    if (tag === "img") {
      add(el, path, "core/image", "image", imageAttributes(el));
    } else if (tag === "video" || tag === "audio") {
      add(el, path, `core/${tag}`, "media", mediaAttributes(el));
    } else if (heading) {
      add(el, path, "core/heading", "text", { content: el.innerHTML.trim(), level: Number(heading[1]), ...styleOf(el) });
      images(el, path);
    } else if (tag === "table") {
      add(el, path, "core/table", "table", tableAttributes(el));
      images(el, path);
    } else if (tag === "a" && path.length === 1) {
      // A link standing on its own: the whole element is its content.
      add(el, path, "core/paragraph", "outer", { content: el.outerHTML });
      images(el, path);
    } else if (tag !== "figure" && (isTextElement(el) || isEmptyParagraph(el))) {
      const name = tag === "li" ? "core/list-item" : "core/paragraph";
      add(el, path, name, "text", { content: el.innerHTML.trim(), ...styleOf(el) });
      images(el, path);
    } else {
      [...el.children].forEach((child, i) => visit(child, [...path, i]));
    }
  };
  [...body.children].forEach((child, i) => visit(child, [i]));
  return out;
};

/**
 * Gives each element the id it had before the HTML changed, so that removing or
 * adding one element does not turn all the following ones into new blocks:
 * first the unchanged elements, then changed ones at the same place.
 */
const identify = (hostId, elements) => {
  const free = new Set(known.get(hostId) || []);
  const ids = new Array(elements.length);
  const claim = (same) =>
    elements.forEach((element, i) => {
      if (ids[i]) return;
      const old = [...free].find((o) => same(o, element));
      if (!old) return;
      ids[i] = old.clientId;
      free.delete(old);
    });
  claim((o, e) => o.html === e.html);
  claim((o, e) => o.tag === e.tag && o.path.join(".") === e.path.join("."));
  claim((o, e) => o.path.join(".") === e.path.join("."));
  claim((o, e) => o.tag === e.tag);
  const result = elements.map((element, i) => ids[i] || `${hostId}${SEPARATOR}${nextNumber++}`);
  known.set(
    hostId,
    elements.map(({ html, tag, path }, i) => ({ clientId: result[i], html, tag, path })),
  );
  return result;
};

/** The virtual blocks of a Custom HTML block (the same objects until it changes). */
export const expandHtmlBlock = (host) => {
  if (!cache.has(host)) {
    const elements = readElements(rawBlockHtml(host));
    const ids = identify(host.clientId, elements);
    cache.set(
      host,
      elements.map(({ name, attributes, path, tag, kind }, i) => {
        const clientId = ids[i];
        refs.set(clientId, { hostId: host.clientId, path, tag, kind });
        return { clientId, hostId: host.clientId, name, attributes, innerBlocks: [] };
      }),
    );
  }
  return cache.get(host);
};

/* ---------- writing back ---------- */

const rename = (el, tag) => {
  const next = el.ownerDocument.createElement(tag);
  attributeList(el).forEach(([name, value]) => next.setAttribute(name, value));
  while (el.firstChild) next.appendChild(el.firstChild);
  el.replaceWith(next);
  return next;
};

const toggle = (el, name, on) => (on ? el.setAttribute(name, "") : el.removeAttribute(name));

const writeCaption = (el, html) => {
  let figure = el.closest("figure");
  let caption = figure?.querySelector("figcaption");
  if (!caption) {
    if (!html) return;
    if (!figure) {
      figure = el.ownerDocument.createElement("figure");
      const target = el.parentElement?.tagName === "A" ? el.parentElement : el;
      target.replaceWith(figure);
      figure.appendChild(target);
    }
    caption = figure.appendChild(el.ownerDocument.createElement("figcaption"));
  }
  caption.innerHTML = html;
};

const writeImage = (img, attrs) => {
  const core = coreDecorativeAttr();
  if ("url" in attrs) {
    img.setAttribute("src", attrs.url);
    img.removeAttribute("srcset");
  }
  if ("alt" in attrs) img.setAttribute("alt", attrs.alt);
  if (attrs[core] === true || attrs[DECORATIVE_ATTR] === true) img.setAttribute("alt", "");
  if ("caption" in attrs) writeCaption(img, String(attrs.caption));
};

const writeMedia = (el, attrs) => {
  ["autoplay", "loop", "muted", "controls"].forEach((name) => name in attrs && toggle(el, name, attrs[name]));
  if ("tracks" in attrs) {
    el.querySelectorAll("track").forEach((t) => t.remove());
    (attrs.tracks || []).forEach((track) => {
      const node = el.appendChild(el.ownerDocument.createElement("track"));
      ["kind", "src", "srclang", "label"].forEach((name) => {
        const value = name === "srclang" ? track.srclang || track.srcLang : track[name];
        if (value) node.setAttribute(name, value);
      });
    });
  }
};

const writeTable = (table, attrs) => {
  const doc = table.ownerDocument;
  if ("caption" in attrs) {
    const caption = table.caption || table.createCaption();
    caption.innerHTML = String(attrs.caption);
  }
  const sections = ["head", "body", "foot"];
  if (!sections.some((s) => s in attrs)) return;
  const current = tableAttributes(table);
  const next = Object.fromEntries(sections.map((s) => [s, s in attrs ? attrs[s] || [] : current[s]]));
  table.querySelectorAll(":scope > thead, :scope > tbody, :scope > tfoot, :scope > tr").forEach((n) => n.remove());
  sections.forEach((s) => {
    if (!next[s].length) return;
    const section = table.appendChild(doc.createElement(`t${s}`));
    next[s].forEach((row) => {
      const tr = section.appendChild(doc.createElement("tr"));
      (row.cells || []).forEach((cell) => {
        const node = tr.appendChild(doc.createElement(cell.tag || (s === "head" ? "th" : "td")));
        (cell.htmlAttributes || []).forEach(([name, value]) => node.setAttribute(name, value));
        if (cell.scope) node.setAttribute("scope", cell.scope);
        node.innerHTML = String(cell.content ?? "");
      });
    });
  });
};

/**
 * Sets one declaration of a style attribute and leaves the others as typed
 * (writing through el.style would rewrite them all, e.g. #111 as rgb()).
 */
export const setStyle = (el, property, value) => {
  if (el.style.getPropertyValue(property) === value) return;
  const source = el.getAttribute("style") || "";
  const declarations = (source.match(/(?:"[^"]*"|'[^']*'|\([^)]*\)|[^;"'(])+/g) || [])
    .map((d) => d.trim())
    .filter((d) => d && d.split(":")[0].trim().toLowerCase() !== property);
  if (value) declarations.push(`${property}: ${value}`);
  if (declarations.length) el.setAttribute("style", `${declarations.join("; ")};`);
  else el.removeAttribute("style");
};

const writeText = (el, attrs) => {
  let node = el;
  if ("level" in attrs && /^H[1-6]$/.test(node.tagName)) node = rename(node, `h${attrs.level}`);
  if ("content" in attrs) node.innerHTML = String(attrs.content);
  if ("style" in attrs || "align" in attrs || "textAlign" in attrs) {
    const typography = attrs.style?.typography || {};
    setStyle(node, "font-size", typography.fontSize || "");
    let align = attrs.textAlign || typography.textAlign || "";
    if (node.classList.contains(JUSTIFY_CLASS)) {
      // The class justifies by itself, so it needs no inline style and has to go with it.
      if (align === "justify") align = node.style.textAlign;
      else node.classList.remove(JUSTIFY_CLASS);
      if (!node.getAttribute("class")) node.removeAttribute("class");
    }
    setStyle(node, "text-align", align);
    const decoration = typography.textDecoration || "";
    if (decoration !== (node.style.textDecorationLine || node.style.textDecoration)) {
      setStyle(node, "text-decoration-line", "");
      setStyle(node, "text-decoration", decoration);
    }
  }
};

/** The element of a reference, or null if the HTML changed meanwhile. */
const find = (body, ref) => {
  const el = elementAt(body, ref.path);
  return el && tagOf(el) === ref.tag ? el : null;
};

/**
 * Looks fixes of HTML elements: htmlColor, htmlFontSize (CSS values) and
 * htmlButton ({ index, background, border, color }) and htmlRun
 * ({ index, color, fontSize }, one styled part of the text). Returns true if handled.
 */
const writeLook = (el, attrs) => {
  if (attrs.htmlColor) {
    setStyle(el, "color", attrs.htmlColor);
    el.querySelectorAll("a").forEach((a) => !a.matches(BUTTON_SELECTOR) && setStyle(a, "color", "inherit"));
  }
  if (attrs.htmlFontSize) {
    setStyle(el, "font-size", attrs.htmlFontSize);
  }
  if (attrs.htmlRun) {
    const run = styledRuns(el)[attrs.htmlRun.index];
    if (run) restyleRun(run, attrs.htmlRun, setStyle);
  }
  if (attrs.htmlButton) {
    const { index, background, border, color } = attrs.htmlButton;
    const button = [...(el.matches(BUTTON_SELECTOR) ? [el] : []), ...el.querySelectorAll(BUTTON_SELECTOR)][index];
    if (!button) return true;
    if (background) {
      setStyle(button, "background", "");
      setStyle(button, "background-color", background);
    }
    if (border) setStyle(button, "border-color", border);
    if (color) setStyle(button, "color", color);
  }
  return !!(attrs.htmlColor || attrs.htmlFontSize || attrs.htmlButton || attrs.htmlRun);
};

export const writeAttributes = (html, ref, attrs) => {
  const body = parseHtml(html);
  const el = find(body, ref);
  if (!el) return html;
  if (writeLook(el, attrs)) return body.innerHTML;
  if (ref.kind === "image") writeImage(el, attrs);
  else if (ref.kind === "media") writeMedia(el, attrs);
  else if (ref.kind === "table") writeTable(el, attrs);
  else if (ref.kind === "outer") {
    if ("content" in attrs) el.outerHTML = String(attrs.content);
  } else writeText(el, attrs);
  return body.innerHTML;
};

/**
 * Puts `markup` before, after or in place of the first referenced element and,
 * when replacing, removes the other ones.
 */
export const spliceElements = (html, list, markup, where = "replace") => {
  const body = parseHtml(html);
  const elements = list.map((ref) => find(body, ref));
  if (!elements.length || elements.some((el) => !el)) return html;
  // An image is inserted next to its figure or link, not inside it.
  const outer = (el) => (el.tagName === "IMG" ? el.closest("figure") || el.closest("a") || el : el);
  const [first, ...rest] = elements.map(outer);
  if (where === "before") first.insertAdjacentHTML("beforebegin", markup);
  else if (where === "after") first.insertAdjacentHTML("afterend", markup);
  else {
    rest.forEach((el) => el.remove());
    if (markup) first.insertAdjacentHTML("afterend", markup);
    first.remove();
  }
  return body.innerHTML;
};

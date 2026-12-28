/**
 * How an element of a Custom HTML block looks in the editor.
 *
 * The editor shows such a block as a preview of its own, so its elements have
 * no node to read colors and sizes from. The HTML is therefore laid out for a
 * moment, invisibly, next to the block (where the theme styles and the
 * background are the same), measured and removed again.
 */
import { select } from "@wordpress/data";
import { parseHtml, rawBlockHtml } from "./text";
import { BUTTON_SELECTOR as BUTTONS, isVirtualId, refOf } from "./htmlSource";
import { measureRun, styledRuns } from "./inlineRuns";
import { getEffectiveBackground, getRGBAObject } from "../ColorHelper";

const MARK = "data-bears-probe";
const UNSAFE = "script, iframe, frame, object, embed, link, meta, base, video, audio, source, track, template, noscript";

/** The parsed HTML without anything that would run or load while measured. */
const inert = (body) => {
  body.querySelectorAll(UNSAFE).forEach((el) => el.remove());
  body.querySelectorAll("*").forEach((el) => {
    [...el.attributes].forEach(({ name }) => {
      if (/^on/i.test(name) || name === "srcset" || name === "autofocus") el.removeAttribute(name);
      else if (name === "src") el.removeAttribute(name);
      else if (name === "id") el.removeAttribute(name);
    });
  });
  return body;
};

const measureElement = (el, view) => {
  const style = view.getComputedStyle(el);
  const text = (el.textContent || "").trim();
  return {
    text,
    color: style.color,
    background: getEffectiveBackground(el),
    fontSize: parseFloat(style.fontSize),
    fontWeight: parseInt(style.fontWeight, 10),
    /** A size set in the HTML itself (on the element or around it). */
    ownSize: !!el.closest("[style*='font-size'], small, font"),
    runs: styledRuns(el).map((run, i) => measureRun(run, el, i)),
    buttons: [...(el.matches(BUTTONS) ? [el] : []), ...el.querySelectorAll(BUTTONS)].map((button) => {
      const s = view.getComputedStyle(button);
      return {
        label: (button.textContent || button.value || "").trim(),
        fill: s.backgroundColor,
        visibleFill: getRGBAObject(s.backgroundColor).opacity > 0,
        borderColor: s.borderTopColor,
        visibleBorder: parseFloat(s.borderTopWidth) > 0 && getRGBAObject(s.borderTopColor).opacity > 0,
        text: s.color,
        page: getEffectiveBackground(button.parentElement),
      };
    }),
  };
};

/* One layout per scan: the rules ask for the same block several times. */
let pending = new Map();

const measureHost = (hostId, iframeBody) => {
  if (pending.has(hostId)) return pending.get(hostId);
  const result = new Map();
  const node = iframeBody?.querySelector(`[data-block="${hostId}"]`);
  const host = select("core/block-editor").getBlock?.(hostId);
  if (node?.parentElement && host) {
    const doc = node.ownerDocument;
    const body = parseHtml(rawBlockHtml(host));
    // Paths are relative to the untouched HTML: mark before removing anything.
    const marked = [];
    const all = [...body.querySelectorAll("*")];
    all.forEach((el, i) => el.setAttribute(MARK, i));
    const pathOf = (el) => {
      const path = [];
      for (let n = el; n && n !== body; n = n.parentElement) path.unshift([...n.parentElement.children].indexOf(n));
      return path.join(".");
    };
    all.forEach((el, i) => marked.push([pathOf(el), i]));
    const probe = doc.createElement("div");
    probe.setAttribute("aria-hidden", "true");
    probe.style.cssText = "position:absolute;left:-99999px;top:0;visibility:hidden;width:600px;";
    [...inert(body).childNodes].forEach((child) => probe.appendChild(doc.importNode(child, true)));
    node.parentElement.insertBefore(probe, node.nextSibling);
    try {
      const byPath = new Map(marked);
      result.get = (path) => {
        const el = result.elements.get(byPath.get(path));
        return el || null;
      };
      result.elements = new Map(
        [...probe.querySelectorAll(`[${MARK}]`)].map((el) => [Number(el.getAttribute(MARK)), measureElement(el, doc.defaultView)]),
      );
    } finally {
      probe.remove();
    }
  }
  if (!pending.size) setTimeout(() => (pending = new Map()), 0);
  pending.set(hostId, result);
  return result;
};

/** Measured look of a virtual block's element, or null. */
export const measureHtmlElement = (block, iframeBody) => {
  if (!isVirtualId(block.clientId)) return null;
  const ref = refOf(block.clientId);
  if (!ref || ref.kind === "image" || ref.kind === "media") return null;
  const host = measureHost(ref.hostId, iframeBody);
  return host.elements ? host.get(ref.path.join(".")) : null;
};

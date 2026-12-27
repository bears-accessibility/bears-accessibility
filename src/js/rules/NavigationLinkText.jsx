/**
 * Menu items whose text does not tell where they go (WCAG 2.4.4, A).
 * Looks at one menu (or submenu) at a time; reported for the whole menu tree.
 */
import { useState } from "@wordpress/element";
import { __ } from "@wordpress/i18n";
import { TextControl } from "@wordpress/components";
import { useDispatch } from "@wordpress/data";
import { escapeHTML } from "@wordpress/escape-html";
import ApplyButton from "../ApplyButton";
import ReviewedButton from "../ReviewedButton";
import NameSuggest from "../ai/NameSuggest";
import { getFreshResult } from "../audit/store";
import { menuItemHash, menuItemId } from "../audit/collectors";
import { contentLanguage } from "../core/language";
import { nameLanguage } from "../core/nameContext";
import HighlightBlock from "../HighlightBlock";
import { isReviewed } from "../core/reviewed";
import { SEVERITY } from "../core/settings";
import { menuLinkProblems } from "../core/templateChecks";
import { toPlainText } from "../core/text";

const ITEMS = ["core/navigation-link", "core/navigation-submenu"];

const FixComponent = ({ block, iframeBody, aiResult, ctx, problem }) => {
  // The problem this text would still have, as an item of the same menu.
  const problemWith = (label) => {
    const items = menuItems(ctx.doc, block);
    return menuLinkProblems(items.map((b) => (b === block ? { ...b.attributes, label: escapeHTML(label.trim()) } : b.attributes || {})))[
      items.indexOf(block)
    ];
  };
  const [text, setText] = useState(() => {
    const suggested = aiResult?.suggestion || "";
    return suggested && problemWith(suggested) ? "" : suggested;
  });
  const still = text.trim() ? problemWith(text) : null;
  const { updateBlockAttributes } = useDispatch("core/block-editor");
  return (
    <div>
      {aiResult?.reason && <p className="bears-ai-reason">{aiResult.reason}</p>}
      <NameSuggest
        payload={() => ({
          kind: "menu-item",
          ...nameLanguage({
            doc: ctx.doc,
            block,
            iframeBody,
            fallback: contentLanguage(ctx.doc.docText()),
            words: menuWords(ctx.doc, block),
          }),
          current: toPlainText(block.attributes.label).trim(),
          href: block.attributes.url || "",
          others: ctx.doc.allBlocks
            .filter((b) => ITEMS.includes(b.name) && b !== block)
            .map((b) => `${toPlainText(b.attributes?.label).trim()} – ${b.attributes?.url || ""}`),
        })}
        onSuggestion={setText}
        isVague={problemWith}
        describe={__("AI suggests a menu item from the address it opens.", "bears-accessibility")}
      />
      <TextControl
        label={__("Write a menu item that names the page it opens:", "bears-accessibility")}
        help={__("For example: “Opening hours” instead of “More”.", "bears-accessibility")}
        value={text}
        onChange={setText}
        __nextHasNoMarginBottom
      />
      <ApplyButton
        label={__("Rename the menu item", "bears-accessibility")}
        onClick={() => {
          updateBlockAttributes(block.clientId, { label: escapeHTML(text.trim()) });
          HighlightBlock(block, iframeBody, false);
        }}
        disabled={!text.trim() || !!still}
        hint={
          still === "duplicate"
            ? __("Another item with this text goes to a different page.", "bears-accessibility")
            : still
              ? __("This text still doesn't say where the link goes.", "bears-accessibility")
              : __("Write the new text first.", "bears-accessibility")
        }
      />
      <ReviewedButton block={block} iframeBody={iframeBody} ruleId="NavigationLinkText" when={`menu:${problem}`} />
    </div>
  );
};

const menuOf = (doc, block) => {
  let top = block;
  for (let p = doc.parentOf(top); p && ITEMS.includes(p.name); p = doc.parentOf(top)) top = p;
  return doc.parentOf(top)?.clientId || "";
};

/** All items (every level) of the menu a block belongs to. */
const menuItems = (doc, block) => {
  const menu = menuOf(doc, block);
  return doc.allBlocks.filter((b) => ITEMS.includes(b.name) && menuOf(doc, b) === menu);
};

/** Labels of the other items; undefined (use the surroundings) if there are none. */
const menuWords = (doc, block) => {
  const words = menuItems(doc, block)
    .filter((b) => b !== block)
    .map((b) => toPlainText(b.attributes?.label).trim())
    .filter(Boolean);
  return words.length ? words : undefined;
};

/** The items of the menu a block belongs to (all levels), once per scan. */
const cache = new WeakMap();
const problemsOf = (doc) => {
  if (cache.has(doc)) return cache.get(doc);
  const menus = new Map();
  for (const b of doc.allBlocks) {
    if (!ITEMS.includes(b.name)) continue;
    const key = menuOf(doc, b);
    if (!menus.has(key)) menus.set(key, []);
    menus.get(key).push(b);
  }
  const found = new Map();
  for (const items of menus.values()) {
    menuLinkProblems(items.map((b) => b.attributes || {})).forEach((problem, i) => {
      if (problem) found.set(items[i].clientId, problem);
    });
  }
  cache.set(doc, found);
  return found;
};

const NavigationLinkText = (block, iframeBody, ctx) => {
  if (!ITEMS.includes(block.name)) return null;
  const local = problemsOf(ctx.doc).get(block.clientId);
  const aiResult = getFreshResult(ctx.audit, "links", menuItemId(block), menuItemHash(block));
  // Found by the page check alone: the built-in rule sees nothing wrong.
  const problem = local || (aiResult ? "generic" : null);
  if (!problem || isReviewed(block, "NavigationLinkText")) return null;
  const text = toPlainText(block.attributes.label).trim();
  return {
    source: local ? "rule" : "ai",
    aiAdvice: !!aiResult,
    severity: local || aiResult?.verdict === "fail" ? SEVERITY.WARNING : SEVERITY.SUGGESTION,
    title: {
      generic: __("A menu item does not say where it goes", "bears-accessibility"),
      url: __("A menu item shows a web address", "bears-accessibility"),
      duplicate: __("Two menu items with the same text go to different pages", "bears-accessibility"),
    }[problem],
    what: "",
    impact: problem === "duplicate" ? __("Screen reader users can't tell the two menu items apart.", "bears-accessibility") : undefined,
    facts: [
      [__("Menu item", "bears-accessibility"), text],
      [__("Opens", "bears-accessibility"), block.attributes.url || ""],
    ].filter(([, v]) => v),
    why: __(
      "Screen reader users often jump from link to link and hear only the link text. A menu item should make sense on its own.",
      "bears-accessibility",
    ),
    fixComponent: (
      <FixComponent key={aiResult ? "ai" : "plain"} block={block} iframeBody={iframeBody} aiResult={aiResult} ctx={ctx} problem={problem} />
    ),
    block,
    mark: text,
  };
};
NavigationLinkText.usesContext = true;

export default NavigationLinkText;

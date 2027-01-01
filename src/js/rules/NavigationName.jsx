/**
 * Several menus on a page need different names (WCAG 1.3.1 / 2.4.1, A).
 * The name is the block's ARIA label, or else the menu's own title.
 */
import { useState } from "@wordpress/element";
import { __ } from "@wordpress/i18n";
import { TextControl } from "@wordpress/components";
import ApplyButton from "../ApplyButton";
import HighlightBlock from "../HighlightBlock";
import { SEVERITY } from "../core/settings";
import { menuNameProblems } from "../core/templateChecks";
import NameSuggest from "../ai/NameSuggest";
import { childrenOf } from "../core/editorContext";
import { contentLanguage } from "../core/language";
import { nameLanguage } from "../core/nameContext";
import { toPlainText } from "../core/text";
import { useBlockActions } from "../core/blockActions";

const FixComponent = ({ block, iframeBody, ctx }) => {
  const [text, setText] = useState("");
  const { updateBlockAttributes } = useBlockActions();
  const isTaken = (name) =>
    ctx.doc.allBlocks
      .filter((b) => b.name === "core/navigation" && identity(b) !== identity(block))
      .some((b) => {
        const other = b.attributes?.ariaLabel || ctx.site?.menus?.[b.clientId] || "";
        return other.trim().toLowerCase() === name.trim().toLowerCase();
      });
  const still = !!text.trim() && isTaken(text);
  return (
    <div>
      <NameSuggest
        payload={() => {
          const items = (b) =>
            childrenOf(b).map((c) => toPlainText(c.attributes?.label).trim()).filter(Boolean);
          const menus = ctx.doc.allBlocks.filter((b) => b.name === "core/navigation" && b !== block);
          return {
            kind: "menu-name",
            ...nameLanguage({
              doc: ctx.doc,
              block,
              iframeBody,
              fallback: contentLanguage(ctx.doc.docText()),
              words: items(block).length ? items(block) : undefined,
            }),
            current: block.attributes?.ariaLabel || "",
            items: items(block),
            others: menus.map((b) => `${b.attributes?.ariaLabel || ""}: ${items(b).join(", ")}`),
          };
        }}
        onSuggestion={setText}
        isVague={isTaken}
        describe={__("AI suggests a name from the items of this menu.", "bears-accessibility")}
      />
      <TextControl
        label={__("Give this menu a name of its own:", "bears-accessibility")}
        help={__("For example: “Main menu” or “Footer links”. Visitors don't see it; screen readers read it.", "bears-accessibility")}
        value={text}
        onChange={setText}
        __nextHasNoMarginBottom
      />
      <ApplyButton
        label={__("Name the menu", "bears-accessibility")}
        onClick={() => {
          updateBlockAttributes(block.clientId, { ariaLabel: text.trim() });
          HighlightBlock(block, iframeBody, false);
        }}
        disabled={!text.trim() || still}
        hint={
          still
            ? __("Another menu already has this name.", "bears-accessibility")
            : __("Write the name first.", "bears-accessibility")
        }
      />
    </div>
  );
};

/** The same menu with the same name shown twice (e.g. a header used again) is one menu. */
const identity = (b) =>
  [
    b.attributes?.ref || childrenOf(b).map((c) => `${toPlainText(c.attributes?.label)}>${c.attributes?.url || ""}`).join("|"),
    (b.attributes?.ariaLabel || "").trim().toLowerCase(),
  ].join("#");

const distinctMenus = (blocks) => {
  const seen = new Set();
  return blocks.filter((b) => {
    if (b.name !== "core/navigation" || seen.has(identity(b))) return false;
    seen.add(identity(b));
    return true;
  });
};

const cache = new WeakMap();
const problemsOf = (ctx) => {
  if (cache.has(ctx.doc)) return cache.get(ctx.doc);
  const menus = distinctMenus(ctx.doc.allBlocks);
  const names = menus.map((b) => b.attributes?.ariaLabel || ctx.site?.menus?.[b.clientId] || "");
  const found = new Map();
  menuNameProblems(names).forEach((problem, i) => {
    if (problem) found.set(menus[i].clientId, { problem, name: names[i] });
  });
  cache.set(ctx.doc, found);
  return found;
};

const NavigationName = (block, iframeBody, ctx) => {
  if (block.name !== "core/navigation") return null;
  const found = problemsOf(ctx).get(block.clientId);
  if (!found) return null;
  return {
    severity: SEVERITY.WARNING,
    title:
      found.problem === "missing"
        ? __("This menu has no name", "bears-accessibility")
        : __("Two menus have the same name", "bears-accessibility"),
    what: "",
    facts: found.name ? [[__("Name", "bears-accessibility"), found.name]] : undefined,
    why: __(
      "Screen readers list the menus of a page by their names. With different names, visitors can pick the one they need.",
      "bears-accessibility",
    ),
    fixComponent: <FixComponent block={block} iframeBody={iframeBody} ctx={ctx} />,
    block,
  };
};

export default NavigationName;

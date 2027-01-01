/**
 * An accordion heading or a tab without a title: the published page has a
 * button without a name (WCAG 4.1.2, A). A Details block without a summary is
 * only called "Details" (WCAG 2.4.6).
 */
import { useState } from "@wordpress/element";
import { __ } from "@wordpress/i18n";
import { TextControl } from "@wordpress/components";
import NameSuggest from "../ai/NameSuggest";
import { contentLanguage } from "../core/language";
import ApplyButton from "../ApplyButton";
import HighlightBlock from "../HighlightBlock";
import { SEVERITY } from "../core/settings";
import { toPlainText, truncate } from "../core/text";
import { escapeHTML } from "@wordpress/escape-html";
import { useBlockActions } from "../core/blockActions";

const ATTRIBUTE = { "core/accordion-heading": "title", "core/tab-panel": "label", "core/details": "summary" };

/** The texts inside the section or tab, in reading order. */
const panelTexts = (block, doc) => {
  const panel = block.name === "core/tab-panel" || block.name === "core/details"
    ? block
    : doc.parentOf(block)?.innerBlocks?.find((b) => b.name === "core/accordion-panel");
  const all = (blocks) => (blocks || []).flatMap((b) => [doc.textOf(b), ...all(b.innerBlocks)]);
  return all(panel?.innerBlocks).filter(Boolean);
};

const FixComponent = ({ block, iframeBody, ctx }) => {
  const [text, setText] = useState("");
  const { updateBlockAttributes } = useBlockActions();
  const texts = panelTexts(block, ctx.doc);
  const starting = truncate(texts[0] || "", 60);
  return (
    <div>
      <TextControl
        label={__("Write a short title that says what is inside:", "bears-accessibility")}
        help={starting ? `${__("The content begins:", "bears-accessibility")} ${starting}` : undefined}
        value={text}
        onChange={setText}
        __nextHasNoMarginBottom
      />
      {texts.length > 0 && (
        <NameSuggest
          payload={() => ({ kind: "section-title", context: texts.slice(0, 10), lang: contentLanguage(ctx.doc.docText()) })}
          onSuggestion={setText}
          describe={__("AI reads what is inside and suggests a short title.", "bears-accessibility")}
          label={__("Suggest a title with AI", "bears-accessibility")}
          loading={__("Writing a title…", "bears-accessibility")}
          notFound={__("The AI could not tell what this is about. Write the title yourself.", "bears-accessibility")}
        />
      )}
      <ApplyButton
        label={__("Add the title", "bears-accessibility")}
        onClick={() => {
          updateBlockAttributes(block.clientId, { [ATTRIBUTE[block.name]]: escapeHTML(text.trim()) });
          HighlightBlock(block, iframeBody, false);
        }}
        disabled={!text.trim()}
        hint={__("Write the text first.", "bears-accessibility")}
      />
    </div>
  );
};

const UnnamedToggle = (block, iframeBody, ctx) => {
  const key = ATTRIBUTE[block.name];
  if (!key || toPlainText(block.attributes?.[key]).trim()) return null;
  const details = block.name === "core/details";
  const title = {
    "core/tab-panel": __("This tab has no title", "bears-accessibility"),
    "core/accordion-heading": __("This accordion section has no title", "bears-accessibility"),
    "core/details": __("This Details block has no title", "bears-accessibility"),
  }[block.name];
  return {
    severity: details ? SEVERITY.WARNING : SEVERITY.ERROR,
    title,
    what: "",
    why: details
      ? __("Visitors see and hear only “Details”, so they don't know what it opens.", "bears-accessibility")
      : __("Screen readers announce it only as “button”, so visitors don't know what it opens.", "bears-accessibility"),
    fixComponent: <FixComponent block={block} iframeBody={iframeBody} ctx={ctx} />,
    block,
  };
};

export default UnnamedToggle;

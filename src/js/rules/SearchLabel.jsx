/**
 * A search button without a name (WCAG 4.1.2, A).
 */
import { useState } from "@wordpress/element";
import { __ } from "@wordpress/i18n";
import { TextControl } from "@wordpress/components";
import { useDispatch } from "@wordpress/data";
import ApplyButton from "../ApplyButton";
import HighlightBlock from "../HighlightBlock";
import { SEVERITY, settings } from "../core/settings";
import { contentLanguage } from "../core/language";
import { searchButtonUnnamed } from "../core/templateChecks";

/** Goes into the page: content language, not the interface language. */
const SEARCH_WORD = { en: "Search", hu: "Keresés", de: "Suchen", fr: "Rechercher", es: "Buscar", it: "Cerca" };

const FixComponent = ({ block, iframeBody, ctx }) => {
  const lang = String(contentLanguage(ctx.doc.docText(500)) || settings.lang.site).split(/[-_]/)[0].toLowerCase();
  const [text, setText] = useState(SEARCH_WORD[lang] || SEARCH_WORD.en);
  const { updateBlockAttributes } = useDispatch("core/block-editor");
  return (
    <div>
      <TextControl
        label={__("Write the text of the search button:", "bears-accessibility")}
        help={block.attributes.buttonUseIcon
          ? __("The button keeps showing the icon; screen readers read this text.", "bears-accessibility")
          : undefined}
        value={text}
        onChange={setText}
        __nextHasNoMarginBottom
      />
      <ApplyButton
        label={__("Name the button", "bears-accessibility")}
        onClick={() => {
          updateBlockAttributes(block.clientId, { buttonText: text.trim() });
          HighlightBlock(block, iframeBody, false);
        }}
        disabled={!text.trim()}
        hint={__("Write the text first.", "bears-accessibility")}
      />
    </div>
  );
};

const SearchLabel = (block, iframeBody, ctx) => {
  if (block.name !== "core/search" || !searchButtonUnnamed(block.attributes || {})) return null;
  return {
    severity: SEVERITY.ERROR,
    what: "",
    why: __(
      "Screen readers announce this only as “button”, so visitors don't know that it starts the search.",
      "bears-accessibility",
    ),
    fixComponent: <FixComponent block={block} iframeBody={iframeBody} ctx={ctx} />,
    block,
  };
};
SearchLabel.usesContext = true;

export default SearchLabel;

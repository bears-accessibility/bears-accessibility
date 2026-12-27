/**
 * Social icons whose name says nothing (WCAG 4.1.2 / 2.4.4, A).
 */
import { useState } from "@wordpress/element";
import { __ } from "@wordpress/i18n";
import { TextControl } from "@wordpress/components";
import { useDispatch } from "@wordpress/data";
import ApplyButton from "../ApplyButton";
import HighlightBlock from "../HighlightBlock";
import { SEVERITY } from "../core/settings";
import { socialLinkProblem } from "../core/templateChecks";
import NameSuggest from "../ai/NameSuggest";
import { contentLanguage } from "../core/language";
import { nameLanguage } from "../core/nameContext";

const FixComponent = ({ block, iframeBody, ctx }) => {
  const [text, setText] = useState("");
  const { updateBlockAttributes } = useDispatch("core/block-editor");
  const isVague = (label) => !!socialLinkProblem({ ...block.attributes, label });
  const still = !!text.trim() && isVague(text);
  return (
    <div>
      <NameSuggest
        payload={() => ({
          kind: "social-icon",
          ...nameLanguage({ doc: ctx.doc, block, iframeBody, fallback: contentLanguage(ctx.doc.docText()) }),
          current: block.attributes.label || "",
          href: block.attributes.url || "",
          service: block.attributes.service || "",
        })}
        onSuggestion={setText}
        isVague={isVague}
        describe={__("AI suggests a name from the address the icon opens.", "bears-accessibility")}
      />
      <TextControl
        label={__("Write where this icon leads:", "bears-accessibility")}
        help={__("For example: “Our photo gallery”. The visitor sees the icon; screen readers read this text.", "bears-accessibility")}
        value={text}
        onChange={setText}
        __nextHasNoMarginBottom
      />
      <ApplyButton
        label={__("Name the icon", "bears-accessibility")}
        onClick={() => {
          updateBlockAttributes(block.clientId, { label: text.trim() });
          HighlightBlock(block, iframeBody, false);
        }}
        disabled={!text.trim() || still}
        hint={
          still
            ? __("This text still doesn't say where the link goes.", "bears-accessibility")
            : __("Write the text first.", "bears-accessibility")
        }
      />
    </div>
  );
};

const SocialLinkLabel = (block, iframeBody, ctx) => {
  if (block.name !== "core/social-link" || !socialLinkProblem(block.attributes || {})) return null;
  return {
    severity: SEVERITY.WARNING,
    what: "",
    facts: [[__("Opens", "bears-accessibility"), block.attributes.url]],
    why: __(
      "Screen readers announce an icon link by its name. “Link” does not tell visitors where it goes.",
      "bears-accessibility",
    ),
    fixComponent: <FixComponent block={block} iframeBody={iframeBody} ctx={ctx} />,
    block,
  };
};
SocialLinkLabel.usesContext = true;

export default SocialLinkLabel;

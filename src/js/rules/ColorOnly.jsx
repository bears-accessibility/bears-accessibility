/**
 * Words that only their color sets apart (WCAG 1.4.1, A).
 */
import { __ } from "@wordpress/i18n";
import ApplyButton from "../ApplyButton";
import HighlightBlock from "../HighlightBlock";
import ReviewedButton from "../ReviewedButton";
import { SEVERITY } from "../core/settings";
import { boldColorRuns, colorOnlyRuns } from "../core/checks18";
import { textFields, writeFields } from "../core/textFields";
import { isReviewed } from "../core/reviewed";
import { isVirtualId } from "../core/htmlSource";
import { useBlockActions } from "../core/blockActions";

const FixComponent = ({ block, iframeBody, fields }) => {
  const { updateBlockAttributes } = useBlockActions();
  return (
    <div>
      <p>{__("If the color says something (for example required, new, sold out), add a second sign: bold, or a word that says it.", "bears-accessibility")}</p>
      <ApplyButton
        label={__("Make them bold too", "bears-accessibility")}
        onClick={() => {
          updateBlockAttributes(block.clientId, writeFields(block, fields, boldColorRuns));
          HighlightBlock(block, iframeBody, false);
        }}
      />
      <ReviewedButton block={block} iframeBody={iframeBody} ruleId="ColorOnly" />
    </div>
  );
};

const ColorOnly = (block, iframeBody) => {
  // In Custom HTML the styled elements are part of the author's own design;
  // in a Classic block the author colored the words by hand.
  if ((isVirtualId(block.clientId) && block.hostName !== "core/freeform") || block.name === "core/heading" || isReviewed(block, "ColorOnly")) return null;
  const fields = textFields(block).filter(({ html }) => /color/i.test(html) && colorOnlyRuns(html).length);
  if (!fields.length) return null;
  const words = fields.flatMap(({ html }) => colorOnlyRuns(html));
  return {
    severity: SEVERITY.SUGGESTION,
    what: "",
    facts: [[__("Colored words", "bears-accessibility"), words.slice(0, 3).join(" · ")]],
    why: __(
      "Color-blind and blind visitors don't notice a difference that is only a color.",
      "bears-accessibility",
    ),
    fixComponent: <FixComponent block={block} iframeBody={iframeBody} fields={fields} />,
    block,
    mark: words[0],
  };
};

export default ColorOnly;

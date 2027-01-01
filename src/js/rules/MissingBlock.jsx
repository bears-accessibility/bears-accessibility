/**
 * 1.8.2 – a block whose plugin is not active. The page still shows its HTML,
 * but BEARS cannot check it until it is kept as a Custom HTML block.
 */
import { __ } from "@wordpress/i18n";
import { createBlock } from "@wordpress/blocks";
import ApplyButton from "../ApplyButton";
import HighlightBlock from "../HighlightBlock";
import ReviewedButton from "../ReviewedButton";
import { isReviewed } from "../core/reviewed";
import { SEVERITY } from "../core/settings";
import { useBlockActions } from "../core/blockActions";

/** Anything BEARS has a check for. */
const CHECKABLE = /<(img|a|h[1-6]|table|video|audio|iframe|button|input|select|textarea)\b/i;

const FixComponent = ({ block, iframeBody }) => {
  const { replaceBlock } = useBlockActions();
  return (
    <div>
      <p>
        {__(
          "Keep it as a Custom HTML block: it looks the same, and BEARS can check and fix it. If you plan to turn the plugin on again, do that instead.",
          "bears-accessibility",
        )}
      </p>
      <ApplyButton
        label={__("Keep it as HTML and check it", "bears-accessibility")}
        onClick={() => {
          const html = block.attributes.originalUndelimitedContent;
          HighlightBlock(block, iframeBody, false);
          return replaceBlock(block.clientId, createBlock("core/html", { content: html }, [], [html]));
        }}
      />
      <ReviewedButton block={block} iframeBody={iframeBody} ruleId="MissingBlock" />
    </div>
  );
};

const MissingBlock = (block, iframeBody) => {
  if (block.name !== "core/missing" || isReviewed(block, "MissingBlock")) return null;
  const html = block.attributes?.originalUndelimitedContent || "";
  if (!CHECKABLE.test(html)) return null;
  return {
    severity: SEVERITY.SUGGESTION,
    title: __("BEARS cannot check this block", "bears-accessibility"),
    what: "",
    facts: [[__("Block", "bears-accessibility"), block.attributes?.originalName || ""]],
    why: __("Its plugin is not active. The page still shows it, with whatever accessibility problems it has.", "bears-accessibility"),
    fixComponent: <FixComponent block={block} iframeBody={iframeBody} />,
    block,
  };
};

export default MissingBlock;

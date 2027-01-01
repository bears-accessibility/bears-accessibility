import { __ } from "@wordpress/i18n";
import { Button } from "@wordpress/components";
import { createBlock } from "@wordpress/blocks";
import HighlightBlock from "../HighlightBlock";
import { SEVERITY } from "../core/settings";
import ApplyButton from "../ApplyButton";
import { getFreshResult } from "../audit/store";
import { headingHash } from "../audit/collectors";
import ReviewedButton from "../ReviewedButton";
import { isReviewed } from "../core/reviewed";
import { carriedAttributes, useBlockActions } from "../core/blockActions";

const FixComponent = ({ block, iframeBody }) => {
  const { replaceBlock } = useBlockActions();
  return (
    <div className="bears-link-fix">
      <p>
        {__(
          "Long text is usually a paragraph, not a heading. Make it a paragraph, or shorten it in the editor.",
          "bears-accessibility",
        )}
      </p>
      <ApplyButton
        label={__("Make it a paragraph", "bears-accessibility")}
        onClick={() => {
          HighlightBlock(block, iframeBody, false);
          return replaceBlock(
            block.clientId,
            createBlock("core/paragraph", { ...carriedAttributes(block.attributes), content: block.attributes.content }),
            { keepAttributes: true },
          );
        }}
      />
      <ReviewedButton block={block} iframeBody={iframeBody} ruleId="HeadingLength" />
    </div>
  );
};

const HeadingLength = (block, iframeBody, ctx) => {
  const isValid = () =>
    block.name === "core/heading" && String(block.attributes.content || "").length > 120 && !isReviewed(block, "HeadingLength");

  if (!isValid()) {
    return null;
  }
  // The AI already says "not a heading" with the same fix: one card is enough.
  const ai = getFreshResult(ctx.audit, "headings", block.clientId, headingHash(ctx.doc, block));
  if (ai?.verdict === "not_heading") return null;

  const what = __(
    "Headings should not contain more than 120 characters.",
    "bears-accessibility",
  );
  const why = __(
    "Sighted users browse web pages quickly, looking for large or bolded headings. Screen reader users rely on headers for contextual understanding. Headers should be concise within the proper structure.",
    "bears-accessibility",
  );

  return {
    severity: SEVERITY.WARNING,
    what,
    why,
    fixComponent: <FixComponent block={block} iframeBody={iframeBody} />,
    block,
  };
};


export default HeadingLength;

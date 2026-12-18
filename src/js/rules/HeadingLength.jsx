import { __ } from "@wordpress/i18n";
import { Button } from "@wordpress/components";
import { useDispatch } from "@wordpress/data";
import { createBlock } from "@wordpress/blocks";
import HighlightBlock from "../HighlightBlock";
import { SEVERITY } from "../core/settings";
import ApplyButton from "../ApplyButton";
import HeadingPreview from "../HeadingPreview";
import { getFreshResult } from "../audit/store";
import { headingHash } from "../audit/collectors";
import ReviewedButton from "../ReviewedButton";
import { isReviewed } from "../core/reviewed";

const FixComponent = ({ block, iframeBody }) => {
  const { replaceBlock } = useDispatch("core/block-editor");
  return (
    <div className="bears-link-fix">
      <p>
        {__(
          "Long text is usually a paragraph, not a heading. Make it a paragraph, or shorten it in the editor.",
          "bears-accessibility",
        )}
      </p>
      <HeadingPreview
        from={{ level: block.attributes.level, text: block.attributes.content }}
        to={{ level: 0, text: block.attributes.content }}
      />
      <ApplyButton
        label={__("Make it a paragraph", "bears-accessibility")}
        onClick={() => {
          replaceBlock(
            block.clientId,
            createBlock("core/paragraph", {
              content: block.attributes.content,
            }),
          );
          HighlightBlock(block, iframeBody, false);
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

HeadingLength.usesContext = true;

export default HeadingLength;

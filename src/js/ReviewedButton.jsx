/**
 * "This is not a problem here" for rules that cannot be certain. The decision
 * is stored at once in post meta (core/reviewed.js): it is not a content
 * change, so it does not need the Save button and does not count as a fix.
 */
import { __ } from "@wordpress/i18n";
import { markReviewed } from "./core/reviewed";
import HighlightBlock from "./HighlightBlock";
import { emitMarked } from "./core/markEvents";
import { NotProblem } from "./notProblemWhen";

const ReviewedButton = ({ block, iframeBody, ruleId, when }) => (
  <NotProblem
    kind={when || ruleId}
    onClick={() => {
      emitMarked(); // counted as dismissed, not as fixed
      markReviewed(block, ruleId);
      if (iframeBody) HighlightBlock(block, iframeBody, false);
    }}
  />
);

export default ReviewedButton;

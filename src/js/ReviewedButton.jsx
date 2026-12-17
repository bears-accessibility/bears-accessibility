/**
 * "This is fine here" for rules that cannot be certain. The choice is stored
 * on the block (REVIEWED_ATTR), so the issue does not come back after saving.
 */
import { Button } from "@wordpress/components";
import { __ } from "@wordpress/i18n";
import { useDispatch } from "@wordpress/data";
import { reviewedAttributes } from "./core/registerExtensions";
import HighlightBlock from "./HighlightBlock";
import { emitMarked } from "./core/markEvents";

const ReviewedButton = ({ block, iframeBody, ruleId }) => {
  const { updateBlockAttributes } = useDispatch("core/block-editor");
  return (
    <p>
      <Button
        variant="tertiary"
        onClick={() => {
          emitMarked();
          updateBlockAttributes(block.clientId, reviewedAttributes(block, ruleId));
          if (iframeBody) HighlightBlock(block, iframeBody, false);
        }}
      >
        {__("This is not a problem here", "bears-accessibility")}
      </Button>
    </p>
  );
};

export default ReviewedButton;

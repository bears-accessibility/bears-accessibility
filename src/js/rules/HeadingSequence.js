import { __ } from "@wordpress/i18n";
import { useDispatch } from "@wordpress/data";
import { Button } from "@wordpress/components";
import HighlightBlock from "../HighlightBlock";

const FixComponent = ({ block, iframeBody, correctHeading }) => {
  const { updateBlockAttributes } = useDispatch("core/block-editor");
  return (
    <div>
      <p>{__(`Transform this into a level ${correctHeading} header.`, "bears-accessibility")}</p>
      <Button
        variant="secondary"
        onClick={() => {
          updateBlockAttributes(block.clientId, {
            ...block.attributes,
            level: correctHeading,
          });
          HighlightBlock(block, iframeBody, false);
        }}
      >
        {__("Apply", "bears-accessibility")}
      </Button>
    </div>
  );
};

const HeadingSequence = (block, iframeBody, context) => {
  let correctHeading = null;
  const isValid = () => {
    if (block.name !== "core/heading") return false;

    const currentHeading = block.attributes.level;
    if (currentHeading == 1) return false;
    
    const lastHeading = context.lastHeading;
    let isInvalid = false;

    if (lastHeading === 1 && currentHeading !== 2) {
      correctHeading = 2;
      isInvalid = true;
    }

    if (currentHeading - lastHeading > 1) {
      correctHeading = lastHeading + 1;
      isInvalid = true;
    }

    context.lastHeading = currentHeading;

    if (isInvalid) return true;
    return false;
  };

  if (!isValid()) {
    return null;
  }

  const what = __("Heading levels should not be skipped.", "bears-accessibility");
  const why =
    __("Sighted users browse web pages quickly, looking for large or bolded headings. Screen reader users rely on headers for contextual understanding. Headers should use the proper structure, skipping levels can cause confusion.", "bears-accessibility");

  return {
    what,
    why,
    fixComponent: (
      <FixComponent
        block={block}
        iframeBody={iframeBody}
        correctHeading={correctHeading}
      />
    ),
    block,
  };
};

export default HeadingSequence;

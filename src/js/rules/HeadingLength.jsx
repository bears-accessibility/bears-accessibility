import { __ } from "@wordpress/i18n";
import { Button } from "@wordpress/components";
import { useDispatch } from "@wordpress/data";
import { createBlock } from "@wordpress/blocks";
import HighlightBlock from "../HighlightBlock";
import ApplyButton from "../ApplyButton";

const FixComponent = ({ block, iframeBody }) => {
  const { replaceBlock } = useDispatch("core/block-editor");
  return (
    <div>
      <p>{__("Transform this into a paragraph.", "bears-accessibility")}</p>
      <ApplyButton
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
    </div>
  );
};

const HeadingLength = (block, iframeBody) => {
  const isValid = () =>
    block.name === "core/heading" && block.attributes.content.length > 120;

  if (!isValid()) {
    return null;
  }

  const what = __(
    "Headings should not contain more than 120 characters.",
    "bears-accessibility",
  );
  const why = __(
    "Sighted users browse web pages quickly, looking for large or bolded headings. Screen reader users rely on headers for contextual understanding. Headers should be concise within the proper structure.",
    "bears-accessibility",
  );

  return {
    what,
    why,
    fixComponent: <FixComponent block={block} iframeBody={iframeBody} />,
    block,
  };
};

export default HeadingLength;

import { __ } from "@wordpress/i18n";
import { Button } from "@wordpress/components";
import { useDispatch } from "@wordpress/data";
import HighlightBlock from "../HighlightBlock";

const FixComponent = ({ block, iframeBody }) => {
  const { updateBlockAttributes } = useDispatch("core/block-editor");

  return (
    <div>
      <p>{__("Transform the first row into a header.", "bears-accessibility")}</p>
      <Button
        variant="secondary"
        onClick={() => {
          const body = block.attributes.body;
          const head = [{ cells: body.shift().cells }];
          updateBlockAttributes(block.clientId, {
            body,
            head,
          });
          HighlightBlock(block, iframeBody, false);
        }}
      >
        {__("Apply", "bears-accessibility")}
      </Button>
    </div>
  );
};

const TableHeader = (block, iframeBody) => {
  const isValid = () =>
    block.name === "core/table" && block?.attributes?.head.length === 0;

  if (!isValid()) {
    return null;
  }

  const what = __("Tables should include at least one header.", "bears-accessibility");
  const why =
    __("Screen readers cannot interpret tables without the proper structure. Table headers provide direction and overview of the content.", "bears-accessibility");

  return {
    what,
    why,
    fixComponent: <FixComponent block={block} iframeBody={iframeBody} />,
    block,
  };
};

export default TableHeader;

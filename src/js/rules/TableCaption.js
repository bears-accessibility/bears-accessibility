import { useState } from "@wordpress/element";
import { __ } from "@wordpress/i18n";
import { TextControl, Button } from "@wordpress/components";
import { useDispatch } from "@wordpress/data";
import HighlightBlock from "../HighlightBlock";

const FixComponent = ({ block, iframeBody }) => {
  const [caption, setCaption] = useState("");
  const { updateBlockAttributes } = useDispatch("core/block-editor");

  return (
    <div>
      <TextControl
        label={__("Table caption", "bears-accessibility")}
        placeholder={__("Enter caption text", "bears-accessibility")}
        value={caption}
        onChange={(value) => setCaption(value)}
      />
      <Button
        disabled={!caption}
        variant="secondary"
        onClick={() => {
          updateBlockAttributes(block.clientId, {
            caption,
          });
          HighlightBlock(block, iframeBody, false);
        }}
      >
        {__("Apply", "bears-accessibility")}
      </Button>
    </div>
  );
};

const TableCaption = (block, iframeBody) => {
  const isValid = () =>
    block.name === "core/table" && block?.attributes?.caption?.text === "";

  if (!isValid()) {
    return null;
  }

  const what =
    __("Tables should include a caption describing the contents of the table.", "bears-accessibility");
  const why =
    __("Screen readers cannot interpret tables without the proper structure. Table captions describe the context and general understanding of the table.", "bears-accessibility");

  return {
    what,
    why,
    fixComponent: <FixComponent block={block} iframeBody={iframeBody} />,
    block,
  };
};

export default TableCaption;

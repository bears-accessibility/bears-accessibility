import { useState } from "@wordpress/element";
import { __ } from "@wordpress/i18n";
import { TextareaControl } from "@wordpress/components";
import { useDispatch } from "@wordpress/data";
import HighlightBlock from "../HighlightBlock";
import ApplyButton from "../ApplyButton";

const FixComponent = ({ block, iframeBody }) => {
  const [alt, setAlt] = useState(block.attributes.alt);
  const { updateBlockAttributes } = useDispatch("core/block-editor");

  return (
    <div>
      <TextareaControl
        label={__(
          "Change the length of the alternative text of the image.",
          "bears-accessibility",
        )}
        placeholder={__("Enter alt text", "bears-accessibility")}
        value={alt}
        onChange={(value) => setAlt(value)}
      />
      <p>{alt.length}/120</p>
      {alt.length === 0 && (
        <p>{__("It cannot be 0 either!", "bears-accessibility")}</p>
      )}
      <ApplyButton
        onClick={() => {
          updateBlockAttributes(block.clientId, { alt });
          HighlightBlock(block, iframeBody, false);
        }}
        disabled={alt.length > 120 || alt.length === 0}
      />
    </div>
  );
};

const ImgAltLength = (block, iframeBody) => {
  const isValid = (block) =>
    block.name === "core/image" && block?.attributes?.alt.length > 120;

  if (!isValid(block)) {
    return null;
  }

  const what = __(
    "Alt attribute text should not contain more than 120 characters.",
    "bears-accessibility",
  );
  const why = __(
    "Screen readers cannot determine what is displayed in an image without alternative text, which describes the content and meaning of the image. Alternative text should be simple and concise.",
    "bears-accessibility",
  );

  return {
    what,
    why,
    fixComponent: <FixComponent block={block} iframeBody={iframeBody} />,
    block,
  };
};

export default ImgAltLength;

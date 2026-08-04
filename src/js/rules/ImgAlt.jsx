import { useState } from "@wordpress/element";
import { __ } from "@wordpress/i18n";
import { TextControl, CheckboxControl } from "@wordpress/components";
import { useDispatch } from "@wordpress/data";
import HighlightBlock from "../HighlightBlock";
import ApplyButton from "../ApplyButton";

const FixComponent = ({ block, iframeBody }) => {
  const [alt, setAlt] = useState("");
  const [isDecor, setIsDecor] = useState(false);
  const { updateBlockAttributes } = useDispatch("core/block-editor");

  return (
    <div>
      <TextControl
        label={__(
          "Enter alternative text for the image.",
          "bears-accessibility",
        )}
        placeholder={__("Enter alternative text", "bears-accessibility")}
        value={alt}
        onChange={(value) => setAlt(value)}
        disabled={isDecor}
      />
      <CheckboxControl
        label={__("Decorative Image", "bears-accessibility")}
        checked={isDecor}
        onChange={(val) => setIsDecor(val)}
      />
      <ApplyButton
        onClick={() => {
          if (!isDecor) updateBlockAttributes(block.clientId, { alt });
          else
            updateBlockAttributes(block.clientId, {
              bears_accessibility_isDecorativeImage: isDecor,
            });
          HighlightBlock(block, iframeBody, false);
        }}
        disabled={!alt && !isDecor}
      />
    </div>
  );
};

const ImgAlt = (block, iframeBody) => {
  const isValid = (block) =>
    (block.name === "core/image" || block.name === "core/cover") &&
    block?.attributes?.alt === "" &&
    !block?.attributes?.bears_accessibility_isDecorativeImage;

  if (!isValid(block)) {
    return null;
  }

  const what = __(
    "Images should include an alt attribute describing the image content.",
    "bears-accessibility",
  );
  const why = __(
    "Screen readers cannot determine what is displayed in an image without alternative text, which describes the content and meaning of the image.",
    "bears-accessibility",
  );

  return {
    what,
    why,
    fixComponent: <FixComponent block={block} iframeBody={iframeBody} />,
    block,
  };
};

export default ImgAlt;

import { useState } from "@wordpress/element";
import { __, sprintf } from "@wordpress/i18n";
import { Notice, TextareaControl } from "@wordpress/components";
import { useDispatch } from "@wordpress/data";
import HighlightBlock from "../HighlightBlock";
import ApplyButton from "../ApplyButton";
import AiStatus from "../ai/AiStatus";
import AiButton from "../ai/AiButton";
import { useAiTask } from "../ai/useAiTask";
import { isAiAvailable, SEVERITY } from "../core/settings";
import { toPlainText } from "../core/text";

const MAX = 125;

const FixComponent = ({ block, iframeBody }) => {
  const [alt, setAlt] = useState(block.attributes.alt || "");
  const ai = useAiTask("alt-shorten");
  const { updateBlockAttributes } = useDispatch("core/block-editor");

  const shorten = async (force = false) => {
    const result = await ai.run(
      { alt: block.attributes.alt, caption: toPlainText(block.attributes.caption), max: MAX },
      { force },
    );
    if (result?.alt) setAlt(result.alt);
  };

  return (
    <div>
      {isAiAvailable() && (
        <AiButton onClick={() => shorten(!!ai.result)} busy={ai.status === "loading"}>
            {__("Shorten with AI", "bears-accessibility")}
          </AiButton>
      )}
      <AiStatus {...ai} onRetry={() => shorten(true)} />
      {ai.result?.long_description_needed && (
        <Notice status="info" isDismissible={false}>
          {__(
            "Some information did not fit into the short alt text. Consider adding a longer description in the text near the image or in the caption.",
            "bears-accessibility",
          )}
        </Notice>
      )}
      <TextareaControl
        label={__("Change the length of the alternative text of the image.", "bears-accessibility")}
        placeholder={__("Enter alt text", "bears-accessibility")}
        value={alt}
        onChange={setAlt}
      />
      <p className={alt.length > MAX ? "bears-error" : ""}>
        {sprintf(
          /* translators: 1: current length, 2: recommended maximum */
          __("%1$d characters (recommended maximum: %2$d)", "bears-accessibility"),
          alt.length,
          MAX,
        )}
      </p>
      {alt.length === 0 && <p>{__("It cannot be 0 either!", "bears-accessibility")}</p>}
      <ApplyButton
        onClick={() => {
          updateBlockAttributes(block.clientId, { alt });
          HighlightBlock(block, iframeBody, false);
        }}
        disabled={alt.length > MAX || alt.length === 0}
        hint={__("Shorten the text to 125 characters or fewer.", "bears-accessibility")}
      />
    </div>
  );
};

const ImgAltLength = (block, iframeBody) => {
  const isValid = (block) =>
    block.name === "core/image" && (block?.attributes?.alt || "").length > MAX;

  if (!isValid(block)) {
    return null;
  }

  const what = __(
    "Alt attribute text should not contain more than 125 characters.",
    "bears-accessibility",
  );
  const why = __(
    "Screen readers cannot determine what is displayed in an image without alternative text, which describes the content and meaning of the image. Alternative text should be simple and concise.",
    "bears-accessibility",
  );

  return {
    severity: SEVERITY.WARNING,
    thumbnail: block.attributes?.url,
    what,
    why,
    fixComponent: <FixComponent block={block} iframeBody={iframeBody} />,
    block,
  };
};

export default ImgAltLength;

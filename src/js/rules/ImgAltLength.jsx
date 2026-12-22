import { useState } from "@wordpress/element";
import { __ } from "@wordpress/i18n";
import { Notice, TextareaControl } from "@wordpress/components";
import { useDispatch } from "@wordpress/data";
import HighlightBlock from "../HighlightBlock";
import ApplyButton from "../ApplyButton";
import { AltLengthHint } from "../AltLengthHint";
import AiStatus from "../ai/AiStatus";
import AiButton from "../ai/AiButton";
import { useAiTask } from "../ai/useAiTask";
import { isAiAvailable, SEVERITY } from "../core/settings";
import { toPlainText } from "../core/text";
import { IMAGE_BLOCKS } from "../core/registerExtensions";
import { altKeyOf, imageRefOf } from "./image/imageContext";
import ReviewedButton from "../ReviewedButton";
import { isReviewed } from "../core/reviewed";

const MAX = 125;

const FixComponent = ({ block, iframeBody }) => {
  const altKey = altKeyOf(block);
  const [alt, setAlt] = useState(block.attributes[altKey] || "");
  const ai = useAiTask("alt-shorten");
  const { updateBlockAttributes } = useDispatch("core/block-editor");

  const shorten = async (force = false) => {
    const result = await ai.run(
      { alt: block.attributes[altKey], caption: toPlainText(block.attributes.caption), max: MAX },
      { force },
    );
    if (result?.alt) setAlt(result.alt);
  };

  return (
    <div>
      {isAiAvailable() && (
        <AiButton describe={__("AI shortens the description and keeps the key details.", "bears-accessibility")} ready={__("Review or edit the shorter description before applying it.", "bears-accessibility")} onClick={() => shorten(!!ai.result)} busy={ai.status === "loading"} done={!!ai.result}>
            {__("Shorten with AI", "bears-accessibility")}
          </AiButton>
      )}
      <AiStatus loadingText={__("Shortening the description…", "bears-accessibility")} {...ai} onRetry={() => shorten(true)} />
      {ai.result?.long_description_needed && (
        <Notice spokenMessage="" status="info" isDismissible={false}>
          {__(
            "Some information did not fit into the short alt text. Consider adding a longer description in the text near the image or in the caption.",
            "bears-accessibility",
          )}
        </Notice>
      )}
      <TextareaControl
        label={__("Shorten the description of the image:", "bears-accessibility")}
        value={alt}
        onChange={setAlt}
        help={<AltLengthHint text={alt} max={MAX} />}
      />
      <ApplyButton
        onClick={() => {
          updateBlockAttributes(block.clientId, { [altKey]: alt });
          HighlightBlock(block, iframeBody, false);
        }}
        disabled={alt.length > MAX || alt.length === 0}
        hint={__("Shorten the text to 125 characters or fewer.", "bears-accessibility")}
      />
      <ReviewedButton block={block} iframeBody={iframeBody} ruleId="ImgAltLength" />
    </div>
  );
};

const ImgAltLength = (block, iframeBody) => {
  // Image, Cover and Media & Text (image media only), like the other image rules.
  const isValid = (block) => {
    if (!IMAGE_BLOCKS.includes(block.name)) return false;
    if (block.name === "core/media-text" && block.attributes?.mediaType !== "image") return false;
    return (block.attributes?.[altKeyOf(block)] || "").length > MAX && !isReviewed(block, "ImgAltLength");
  };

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
    thumbnail: imageRefOf(block).url,
    what,
    why,
    fixComponent: <FixComponent block={block} iframeBody={iframeBody} />,
    block,
  };
};

export default ImgAltLength;

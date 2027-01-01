/**
 * 1.8.2 – the featured image without a text alternative (WCAG 1.1.1).
 *
 * Themes show it above the post and in lists of posts, taking the text from
 * the Media Library. Reported once, on the page as a whole.
 */
import { useState } from "@wordpress/element";
import { __ } from "@wordpress/i18n";
import { TextControl } from "@wordpress/components";
import { useDispatch } from "@wordpress/data";
import ApplyButton from "../ApplyButton";
import AiButton from "../ai/AiButton";
import AiStatus from "../ai/AiStatus";
import { useAiTask } from "../ai/useAiTask";
import { NotProblem } from "../notProblemWhen";
import { isAiReadableImage } from "./image/imageContext";
import { contentLanguage } from "../core/language";
import { isAiAvailable, SEVERITY } from "../core/settings";
import { hash } from "../core/text";
import { dismissKey, dismissLabel, STORE } from "../audit/store";

const TITLE = () => __("The featured image has no text alternative", "bears-accessibility");
const keyOf = (image) => dismissKey("featured-image", String(image.id), hash(image.src));

const FixComponent = ({ ctx, image }) => {
  const [alt, setAlt] = useState("");
  const { saveEntityRecord } = useDispatch("core");
  const { createErrorNotice } = useDispatch("core/notices");
  const { dismiss } = useDispatch(STORE);
  const ai = useAiTask("alt-text");

  const suggest = async (force = false) => {
    const result = await ai.run(
      {
        attachment_id: image.id,
        url: image.src,
        lang: contentLanguage(ctx.doc.docText()),
        lang_confident: true,
        context: {
          block_name: "core/post-featured-image",
          post_title: ctx.doc.postTitle,
          after_text: ctx.doc.docText(600),
        },
      },
      { force },
    );
    const text = result?.alt || result?.alt_if_informative;
    if (text) setAlt(text);
  };

  const save = async () => {
    try {
      await saveEntityRecord("postType", "attachment", { id: image.id, alt_text: alt.trim() }, { throwOnError: true });
    } catch (e) {
      createErrorNotice(__("The text could not be saved to the Media Library.", "bears-accessibility"), { type: "snackbar" });
    }
  };

  return (
    <div>
      {isAiAvailable() && isAiReadableImage(image.src) && (
        <AiButton
          describe={__("AI looks at the picture and writes a short description.", "bears-accessibility")}
          ready={__("Review or edit the suggested text before saving it.", "bears-accessibility")}
          onClick={() => suggest(!!ai.result)}
          busy={ai.status === "loading"}
          done={!!ai.result}
        >
          {__("Describe the picture with AI", "bears-accessibility")}
        </AiButton>
      )}
      <AiStatus loadingText={__("Looking at the picture…", "bears-accessibility")} {...ai} onRetry={() => suggest(true)} />
      <TextControl
        label={__("Briefly describe what the image shows or what it is for:", "bears-accessibility")}
        help={__("It is saved to the Media Library, so it is used wherever this picture appears.", "bears-accessibility")}
        value={alt}
        onChange={setAlt}
        __nextHasNoMarginBottom
      />
      <ApplyButton
        label={__("Save the text", "bears-accessibility")}
        onClick={save}
        disabled={!alt.trim()}
        hint={__("Write the text first.", "bears-accessibility")}
      />
      <NotProblem kind="FeaturedImage" onClick={() => dismiss(keyOf(image), dismissLabel(TITLE(), image.title))} />
    </div>
  );
};

const FeaturedImage = (block, iframeBody, ctx) => {
  if (block !== ctx.doc.allBlocks[0]) return null;
  const image = ctx.site?.featured;
  if (!image || image.alt.trim() || ctx.audit.dismissed[keyOf(image)]) return null;
  return {
    severity: SEVERITY.WARNING,
    key: "FeaturedImage",
    title: TITLE(),
    what: "",
    thumbnail: image.src,
    why: __("Themes show it above the post and in lists of posts. Screen reader users learn nothing about it.", "bears-accessibility"),
    fixComponent: <FixComponent ctx={ctx} image={image} />,
    block: null,
  };
};
FeaturedImage.scope = ["content"];

export default FeaturedImage;

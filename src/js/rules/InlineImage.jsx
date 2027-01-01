/**
 * 1.8.2 – pictures inserted into a text (paragraph, list item, table cell,
 * heading …) without a usable text alternative (WCAG 1.1.1). The editor
 * writes alt="" by itself, so only role="presentation" (which BEARS adds for
 * "decorative") says the empty text was meant.
 */
import { useState } from "@wordpress/element";
import { __ } from "@wordpress/i18n";
import { CheckboxControl, TextControl } from "@wordpress/components";
import ApplyButton from "../ApplyButton";
import HighlightBlock from "../HighlightBlock";
import AiButton from "../ai/AiButton";
import AiStatus from "../ai/AiStatus";
import { useAiTask } from "../ai/useAiTask";
import { isFileNameText, isGenericAlt } from "../core/genericWords";
import { isVirtualId } from "../core/htmlSource";
import { isAiReadableImage } from "./image/imageContext";
import { contentLanguage } from "../core/language";
import { isAiAvailable, SEVERITY } from "../core/settings";
import { isDecorativeImg, parseHtml, setAtPath, toPlainText, truncate } from "../core/text";
import { textFields } from "../core/textFields";
import { useBlockActions } from "../core/blockActions";

/** Is the picture a link's only content? Then the link check names it. */
const isWholeLink = (img) => {
  const link = img.closest("a");
  return !!link && !link.textContent.trim() && link.querySelectorAll("img").length === 1;
};

/** The pictures of a block's texts that need a text alternative. */
export const inlineImages = (block) =>
  textFields(block).flatMap(({ path, html }) => {
    if (!/<img\b/i.test(html)) return [];
    const body = parseHtml(html);
    return [...body.querySelectorAll("img")].flatMap((img, index) => {
      const alt = img.getAttribute("alt") || "";
      if (isDecorativeImg(img)) return [];
      if (alt.trim() && !isFileNameText(alt) && !isGenericAlt(alt)) return [];
      if (!alt.trim() && isWholeLink(img)) return [];
      return [{ path, index, alt, src: img.getAttribute("src") || "", id: Number(/(?:^|\s)wp-image-(\d+)/.exec(img.className || "")?.[1] || 0), text: toPlainText(html) }];
    });
  });

const FixComponent = ({ block, iframeBody, ctx, image }) => {
  const [alt, setAlt] = useState(image.alt);
  const [decorative, setDecorative] = useState(false);
  const { updateBlockAttributes } = useBlockActions();
  const ai = useAiTask("alt-text");

  const suggest = async (force = false) => {
    const result = await ai.run(
      {
        attachment_id: image.id,
        url: image.src,
        lang: contentLanguage(ctx.doc.docText()),
        lang_confident: true,
        context: { block_name: block.name, post_title: ctx.doc.postTitle, before_text: truncate(image.text, 300) },
      },
      { force },
    );
    if (!result) return;
    setDecorative(result.role === "decorative");
    const text = result.alt || result.alt_if_informative;
    if (text) setAlt(text);
  };

  const apply = () => {
    const field = textFields(block).find((f) => f.path.join(".") === image.path.join("."));
    if (!field) return false;
    const body = parseHtml(field.html);
    const img = body.querySelectorAll("img")[image.index];
    if (!img) return false;
    img.setAttribute("alt", decorative ? "" : alt.trim());
    if (decorative) img.setAttribute("role", "presentation");
    else img.removeAttribute("role");
    HighlightBlock(block, iframeBody, false);
    return updateBlockAttributes(block.clientId, setAtPath(block.attributes, image.path, body.innerHTML));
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
        value={alt}
        onChange={setAlt}
        disabled={decorative}
        __nextHasNoMarginBottom
      />
      <CheckboxControl
        label={__("Decorative image", "bears-accessibility")}
        checked={decorative}
        onChange={setDecorative}
        __nextHasNoMarginBottom
      />
      <ApplyButton
        label={decorative ? __("Mark as decorative", "bears-accessibility") : __("Save the text", "bears-accessibility")}
        onClick={apply}
        disabled={!decorative && (!alt.trim() || isFileNameText(alt) || isGenericAlt(alt))}
        hint={__("Write what the picture shows, or mark it as decorative.", "bears-accessibility")}
      />
    </div>
  );
};

const InlineImage = (block, iframeBody, ctx) => {
  if (isVirtualId(block.clientId)) return null; // checked as images of their own
  return inlineImages(block).map((image) => ({
    severity: image.alt.trim() ? SEVERITY.WARNING : SEVERITY.ERROR,
    key: `InlineImage:${block.clientId}:${image.path.join(".")}:${image.index}`,
    title: image.alt.trim()
      ? __("A picture in the text is not described", "bears-accessibility")
      : __("A picture in the text has no text alternative", "bears-accessibility"),
    what: "",
    thumbnail: image.src,
    why: __("Screen readers skip it or read its file name, so its message is lost.", "bears-accessibility"),
    fixComponent: <FixComponent key={`${image.path.join(".")}:${image.index}`} block={block} iframeBody={iframeBody} ctx={ctx} image={image} />,
    block,
  }));
};

export default InlineImage;

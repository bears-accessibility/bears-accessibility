/**
 * A video whose picture carries information that is not said aloud needs it in
 * words (WCAG 1.2.3 / 1.2.5). Only the editor knows, so BEARS asks.
 */
import { useState } from "@wordpress/element";
import { __ } from "@wordpress/i18n";
import { TextareaControl } from "@wordpress/components";
import { createBlock } from "@wordpress/blocks";
import { escapeHTML } from "@wordpress/escape-html";
import ApplyButton from "../ApplyButton";
import HighlightBlock from "../HighlightBlock";
import ReviewedButton from "../ReviewedButton";
import { SEVERITY } from "../core/settings";
import { transcriptNear } from "../core/checks14";
import { mentionsDescription } from "../core/checks18";
import { contentLanguage } from "../core/language";
import { listLang } from "../core/wordlists";
import { toPlainText } from "../core/text";
import { isReviewed } from "../core/reviewed";
import { useBlockActions } from "../core/blockActions";

/** Goes into the page: content language. */
const LABEL = { en: "Video description", hu: "A videó leírása", de: "Videobeschreibung" };

const FixComponent = ({ block, iframeBody, lang }) => {
  const [text, setText] = useState("");
  const { insertAfter } = useBlockActions();
  return (
    <div>
      <TextareaControl
        label={__("Does the picture show something that is not said aloud (text on screen, actions, places)? Write it here:", "bears-accessibility")}
        rows={5}
        value={text}
        onChange={setText}
      />
      <ApplyButton
        label={__("Add the description", "bears-accessibility")}
        onClick={() => {
          const paragraphs = text
            .split(/\n+/)
            .map((line) => line.trim())
            .filter(Boolean)
            .map((line) => createBlock("core/paragraph", { content: escapeHTML(line) }));
          HighlightBlock(block, iframeBody, false);
          return insertAfter(block, createBlock("core/details", { summary: LABEL[listLang(lang)] }, paragraphs));
        }}
        disabled={!text.trim()}
        hint={__("Write the text first.", "bears-accessibility")}
      />
      <ReviewedButton block={block} iframeBody={iframeBody} ruleId="VideoDescription" />
    </div>
  );
};

const VideoDescription = (block, iframeBody, ctx) => {
  if (block.name !== "core/video" || !block.attributes?.src || block.attributes.muted) return null;
  if (isReviewed(block, "VideoDescription")) return null;
  const lang = contentLanguage(ctx.doc.docText(1000));
  const index = ctx.doc.allBlocks.indexOf(block);
  const nearby = ctx.doc.allBlocks.slice(index + 1, index + 8);
  if (mentionsDescription(toPlainText(block.attributes.caption)) || nearby.some((b) => mentionsDescription(`${toPlainText(b.attributes?.summary)} ${ctx.doc.textOf(b)}`))) return null;
  if (transcriptNear(ctx.doc.allBlocks, index, ctx.doc.textOf, lang).state === "ok") return null;
  return {
    severity: SEVERITY.SUGGESTION,
    what: "",
    why: __(
      "Blind visitors hear the sound but miss what only the picture shows.",
      "bears-accessibility",
    ),
    fixComponent: <FixComponent block={block} iframeBody={iframeBody} lang={lang} />,
    block,
  };
};

export default VideoDescription;

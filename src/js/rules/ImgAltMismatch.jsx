/**
 * The AI check found that a written text alternative does not fit the picture
 * or says nothing about it. Shown only for those two cases.
 */
import { useState } from "@wordpress/element";
import { __ } from "@wordpress/i18n";
import { TextareaControl } from "@wordpress/components";
import { useDispatch } from "@wordpress/data";
import ApplyButton from "../ApplyButton";
import HighlightBlock from "../HighlightBlock";
import OptionButton from "../OptionButton";
import { dismissKey, dismissLabel, getFreshResult, STORE } from "../audit/store";
import { altHash } from "../audit/altItems";
import { SEVERITY } from "../core/settings";
import { altKeyOf, imageRefOf } from "./image/imageContext";
import { IMAGE_BLOCKS, isMarkedDecorative } from "../core/registerExtensions";
import { useBlockActions } from "../core/blockActions";

const FixComponent = ({ block, iframeBody, result, hash }) => {
  const key = altKeyOf(block);
  const [text, setText] = useState(result.suggestion);
  const { updateBlockAttributes } = useBlockActions();
  const { dismiss } = useDispatch(STORE);
  return (
    <div>
      <TextareaControl label={__("Suggested text alternative:", "bears-accessibility")} rows={3} value={text} onChange={setText} />
      <ApplyButton
        label={__("Use this text", "bears-accessibility")}
        onClick={() => {
          updateBlockAttributes(block.clientId, { [key]: text.trim() });
          HighlightBlock(block, iframeBody, false);
        }}
        disabled={!text.trim()}
        hint={__("Write the text first.", "bears-accessibility")}
      />
      <OptionButton
        onClick={() => {
          HighlightBlock(block, iframeBody, false);
          dismiss(dismissKey("alts", block.clientId, hash), dismissLabel(__("Current text kept", "bears-accessibility"), block.attributes?.[key]));
        }}
      >
        {__("Keep the current text", "bears-accessibility")}
      </OptionButton>
    </div>
  );
};

const ImgAltMismatch = (block, iframeBody, ctx) => {
  if (!IMAGE_BLOCKS.includes(block.name) || isMarkedDecorative(block)) return null;
  const alt = String(block.attributes?.[altKeyOf(block)] || "").trim();
  if (!alt) return null;
  const hash = altHash(block);
  const result = getFreshResult(ctx.audit, "alts", block.clientId, hash);
  if (!result) return null;
  const mismatch = result.verdict === "mismatch";
  return {
    source: "ai",
    severity: SEVERITY.WARNING,
    thumbnail: imageRefOf(block).url,
    title: mismatch
      ? __("The text alternative does not match the image", "bears-accessibility")
      : __("The text alternative says nothing about the image", "bears-accessibility"),
    impact: mismatch ? __("Screen reader users get wrong information about the image.", "bears-accessibility") : undefined,
    // Shortening a text that does not fit the image would keep what is wrong.
    replaces: [`ImgAltLength:${block.clientId}`],
    what: "",
    why: result.reason || __("Screen reader users hear this text instead of seeing the image.", "bears-accessibility"),
    facts: [[__("Current text", "bears-accessibility"), alt]],
    fixComponent: <FixComponent block={block} iframeBody={iframeBody} result={result} hash={hash} />,
    block,
  };
};

export default ImgAltMismatch;

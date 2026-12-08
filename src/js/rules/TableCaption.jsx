import { useState } from "@wordpress/element";
import { __ } from "@wordpress/i18n";
import { TextControl } from "@wordpress/components";
import { useDispatch } from "@wordpress/data";
import { escapeHTML } from "@wordpress/escape-html";
import HighlightBlock from "../HighlightBlock";
import ApplyButton from "../ApplyButton";
import AiStatus from "../ai/AiStatus";
import AiButton from "../ai/AiButton";
import { useAiTask } from "../ai/useAiTask";
import { contentLanguage } from "../core/language";
import { isAiAvailable, SEVERITY } from "../core/settings";
import { toPlainText } from "../core/text";
import { isMarkedLayout } from "../core/table";
import { getFreshResult } from "../audit/store";
import { tableHash } from "../audit/collectors";

const tableRows = (block) =>
  ["head", "body"].flatMap((section) =>
    (block.attributes?.[section] || []).map((row) =>
      (row.cells || []).map((cell) => toPlainText(cell.content)),
    ),
  );

const FixComponent = ({ block, iframeBody, ctx }) => {
  const [caption, setCaption] = useState("");
  const ai = useAiTask("table-caption");
  const { updateBlockAttributes } = useDispatch("core/block-editor");

  const generate = async (force = false) => {
    const result = await ai.run(
      {
        rows: tableRows(block).slice(0, 8),
        lang: contentLanguage(ctx.doc.docText()),
        heading: ctx.doc.nearestHeading(block),
        before_text: ctx.doc.surroundingText(block, { maxChars: 400 }).before,
      },
      { force },
    );
    if (result?.caption) setCaption(result.caption);
  };

  return (
    <div>
      {isAiAvailable() && (
        <AiButton onClick={() => generate(!!ai.result)} busy={ai.status === "loading"}>
            {__("Suggest caption with AI", "bears-accessibility")}
          </AiButton>
      )}
      <AiStatus {...ai} onRetry={() => generate(true)} />
      <TextControl
        label={__("Table caption", "bears-accessibility")}
        placeholder={__("Enter caption text", "bears-accessibility")}
        value={caption}
        onChange={setCaption}
      />
      <ApplyButton
        onClick={() => {
          updateBlockAttributes(block.clientId, { caption: escapeHTML(caption) });
          HighlightBlock(block, iframeBody, false);
        }}
        disabled={!caption.trim()}
        hint={__("Write a caption first.", "bears-accessibility")}
      />
    </div>
  );
};

const TableCaption = (block, iframeBody, ctx) => {
  // RichTextData (WP 6.5+) or string: compare the plain text.
  if (block.name !== "core/table" || toPlainText(block.attributes?.caption) !== "") {
    return null;
  }
  // A layout table is not a data table: it needs no caption either.
  if (isMarkedLayout(block.attributes)) return null;
  const verdict = getFreshResult(ctx.audit, "tables", block.clientId, tableHash(block));
  if (verdict?.layout_table && verdict.confidence >= 0.7) return null;

  const what = __(
    "Tables should include a caption describing the contents of the table.",
    "bears-accessibility",
  );
  const why = __(
    "Screen readers cannot interpret tables without the proper structure. Table captions describe the context and general understanding of the table.",
    "bears-accessibility",
  );

  return {
    severity: SEVERITY.WARNING,
    what,
    why,
    fixComponent: <FixComponent block={block} iframeBody={iframeBody} ctx={ctx} />,
    block,
  };
};
TableCaption.usesContext = true;

export default TableCaption;

import { useState } from "@wordpress/element";
import { __, sprintf } from "@wordpress/i18n";
import { Button, TextControl } from "@wordpress/components";
import { useDispatch } from "@wordpress/data";
import { escapeHTML } from "@wordpress/escape-html";
import HighlightBlock from "../HighlightBlock";
import ApplyButton from "../ApplyButton";
import OptionButton from "../OptionButton";
import AiStatus from "../ai/AiStatus";
import AiButton from "../ai/AiButton";
import { useAiTask } from "../ai/useAiTask";
import { contentLanguage } from "../core/language";
import { isAiAvailable, SEVERITY } from "../core/settings";
import { quote, toPlainText } from "../core/text";
import { isMarkedLayout } from "../core/table";
import { getFreshResult } from "../audit/store";
import { tableHash } from "../audit/collectors";
import ReviewedButton from "../ReviewedButton";
import { isReviewed } from "../core/reviewed";

const tableRows = (block) =>
  ["head", "body"].flatMap((section) =>
    (block.attributes?.[section] || []).map((row) =>
      (row.cells || []).map((cell) => toPlainText(cell.content)),
    ),
  );

const FixComponent = ({ block, iframeBody, ctx }) => {
  // Only a heading RIGHT above the table names it (a heading further up is
  // usually the title of a whole section). The button fills the field;
  // Apply stays the one action that changes the page.
  const all = ctx?.doc?.allBlocks || [];
  const prev = all[all.indexOf(block) - 1];
  const heading = prev?.name === "core/heading" && ctx.doc.parentOf(prev) === ctx.doc.parentOf(block) ? ctx.doc.textOf(prev) : "";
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
        <AiButton describe={__("AI suggests a caption from the table content.", "bears-accessibility")} ready={__("Review or edit the suggested caption before applying it.", "bears-accessibility")} onClick={() => generate(!!ai.result)} busy={ai.status === "loading"} done={!!ai.result}>
            {__("Suggest caption with AI", "bears-accessibility")}
          </AiButton>
      )}
      <AiStatus loadingText={__("Reading the table and writing a caption…", "bears-accessibility")} {...ai} onRetry={() => generate(true)} />
      <TextControl
        label={__("Type a caption that says what the table is about:", "bears-accessibility")}
        help={__("For example: “Workshop prices”.", "bears-accessibility")}
        value={caption}
        onChange={setCaption}
      />
      {heading && caption.trim() !== heading && (
        <OptionButton onClick={() => setCaption(heading)}>
          {sprintf(
            /* translators: %s: text of the heading right above the table */
            __("Copy the heading right above the table: %s", "bears-accessibility"),
            quote(heading),
          )}
        </OptionButton>
      )}
      <ApplyButton
        onClick={() => {
          updateBlockAttributes(block.clientId, { caption: escapeHTML(caption) });
          HighlightBlock(block, iframeBody, false);
        }}
        disabled={!caption.trim()}
        hint={__("Write a caption first.", "bears-accessibility")}
      />
      <ReviewedButton block={block} iframeBody={iframeBody} ruleId="TableCaption" />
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
  if (isReviewed(block, "TableCaption")) return null;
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

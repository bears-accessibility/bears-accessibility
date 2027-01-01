/**
 * A linked PDF from the Media Library: many PDFs are not accessible, so the AI
 * can put a short one on the page as blocks. The link stays.
 */
import { useState } from "@wordpress/element";
import { __, sprintf } from "@wordpress/i18n";
import { CheckboxControl, Notice } from "@wordpress/components";
import ApplyButton from "../ApplyButton";
import HighlightBlock from "../HighlightBlock";
import ReviewedButton from "../ReviewedButton";
import AiButton from "../ai/AiButton";
import AiStatus from "../ai/AiStatus";
import { useAiTask } from "../ai/useAiTask";
import { isAiAvailable, SEVERITY } from "../core/settings";
import { pdfLinks } from "../core/checks18";
import { textFields } from "../core/textFields";
import { sectionLines, sectionSpecs } from "../core/structureBlocks";
import { toBlock } from "../core/toBlock";
import { contentLanguage } from "../core/language";
import { isReviewed } from "../core/reviewed";
import { isVirtualId } from "../core/htmlSource";
import { useBlockActions } from "../core/blockActions";

const numbers = (text) =>
  String(text)
    .split(/(\d[\d .,:/–-]*\d|\d)/)
    .map((part, i) => (i % 2 ? <mark key={i}>{part}</mark> : part));

const FixComponent = ({ block, iframeBody, url, ctx }) => {
  const ai = useAiTask("pdf-content");
  const { insertAfter } = useBlockActions();
  const [compared, setCompared] = useState(false);
  const sections = ai.result?.sections || [];
  const run = (force) => {
    setCompared(false);
    return ai.run(
      { url, attachment_id: block.name === "core/file" ? block.attributes?.id || 0 : 0, lang: contentLanguage(ctx.doc.docText()) },
      { force },
    );
  };
  const apply = () => {
    const level = ctx.doc.previousHeading(block)?.level || 1;
    const blocks = sectionSpecs(sections, level).map(toBlock);
    // Kept with the content: this PDF is on the page (undo removes it too).
    blocks[0].attributes.metadata = { ...blocks[0].attributes.metadata, bearsPdf: url };
    HighlightBlock(block, iframeBody, false);
    return insertAfter(block, blocks);
  };
  return (
    <div>
      <p>{__("The content of the PDF can go below the link as text. The link stays.", "bears-accessibility")}</p>
      <AiButton
        describe={__("AI reads the PDF and prepares its content as headings, text, lists and tables.", "bears-accessibility")}
        ready={__("Compare it with the PDF before adding it.", "bears-accessibility")}
        onClick={() => run(!!ai.result)}
        busy={ai.status === "loading"}
        done={!!ai.result}
        again={__("Read it again with AI", "bears-accessibility")}
      >
        {__("Read the PDF with AI", "bears-accessibility")}
      </AiButton>
      <AiStatus {...ai} onRetry={() => run(true)} loadingText={__("Reading the PDF…", "bears-accessibility")} />
      {sections.length > 0 && (
        <>
          <div className="bears-link-preview bears-text-preview">
            <span className="bears-link-preview__label">{__("After the fix:", "bears-accessibility")}</span>
            {sectionLines(sections).map((line, i) => (
              <p key={i}>{numbers(line.replace(/\[([^\]]+)\]\((?:https?:|mailto:)[^)\s]+\)/g, "$1"))}</p>
            ))}
          </div>
          {ai.result.unreadable && (
            <Notice spokenMessage="" status="warning" isDismissible={false}>
              {sprintf(/* translators: %s: note from the AI */ __("Not read: %s", "bears-accessibility"), ai.result.unreadable)}
            </Notice>
          )}
          <CheckboxControl
            label={__("I compared the text and the highlighted numbers with the PDF", "bears-accessibility")}
            checked={compared}
            onChange={setCompared}
            __nextHasNoMarginBottom
          />

        </>
      )}
      <ApplyButton
        label={__("Put the content below the link", "bears-accessibility")}
        onClick={apply}
        disabled={!ai.result || !compared}
        hint={ai.result ? __("Compare it with the PDF first.", "bears-accessibility") : __("Let AI read the PDF first.", "bears-accessibility")}
      />
      <ReviewedButton block={block} iframeBody={iframeBody} ruleId="PdfContent" />
    </div>
  );
};

const PdfContent = (block, iframeBody, ctx) => {
  if (!isAiAvailable() || (isVirtualId(block.clientId) && block.hostName !== "core/freeform") || isReviewed(block, "PdfContent")) return null;
  const urls = block.name === "core/file"
    ? pdfLinks(`<a href="${block.attributes?.href || ""}">x</a>`)
    : textFields(block).flatMap(({ html }) => pdfLinks(html));
  // Only files of this site's Media Library can be read.
  const url = urls.find((u) => u.includes("/uploads/"));
  if (!url || ctx.doc.allBlocks.some((b) => b.attributes?.metadata?.bearsPdf === url)) return null;
  return {
    severity: SEVERITY.SUGGESTION,
    what: "",
    why: __(
      "PDFs are often hard to use with a screen reader and on a phone. Text on the page works for everyone.",
      "bears-accessibility",
    ),
    fixComponent: <FixComponent block={block} iframeBody={iframeBody} url={url} ctx={ctx} />,
    block,
  };
};
PdfContent.scope = ["content"];

export default PdfContent;

/**
 * 1.4 – Text that is hard to read (WCAG 3.1.5, AAA – suggestion).
 *
 * Paragraphs of 40+ words with very long sentences or a low reading-ease
 * score (core/readability.js). Only a suggestion: legal or scientific texts
 * may need to be complex. AI: writes a simpler version that keeps the facts.
 * It can be applied when the paragraph has no links or formatting (else
 * they would be lost); otherwise it is shown to copy from.
 */
import { useState } from "@wordpress/element";
import { __, sprintf } from "@wordpress/i18n";
import { useDispatch } from "@wordpress/data";
import { escapeHTML } from "@wordpress/escape-html";
import HighlightBlock from "../HighlightBlock";
import ApplyButton from "../ApplyButton";
import ReviewedButton from "../ReviewedButton";
import BeforeAfter from "../BeforeAfter";
import AiButton from "../ai/AiButton";
import AiStatus from "../ai/AiStatus";
import { useAiTask } from "../ai/useAiTask";
import { contentLanguage } from "../core/language";
import { hasLists } from "../core/wordlists";
import { isReviewed } from "../core/reviewed";
import { isAiAvailable, SEVERITY } from "../core/settings";
import { toHtml, toPlainText } from "../core/text";
import { isPlainHtml } from "../core/textedit";
import { isHardToRead, readability } from "../core/readability";

const FixComponent = ({ block, iframeBody, lang, text }) => {
  const { updateBlockAttributes } = useDispatch("core/block-editor");
  const ai = useAiTask("simplify");
  const plain = isPlainHtml(toHtml(block.attributes?.content));
  const [copied, setCopied] = useState(false);

  const suggest = (force = false) => ai.run({ lang, text }, { force });
  const simpler = ai.result?.text || "";

  return (
    <div>
      <ul className="bears-tips">
        <li>{__("Split long sentences: one thought per sentence.", "bears-accessibility")}</li>
        <li>{__("Use everyday words instead of technical terms, or explain them.", "bears-accessibility")}</li>
        <li>{__("Put the most important information first.", "bears-accessibility")}</li>
      </ul>
      {isAiAvailable() && (
        <AiButton onClick={() => suggest(!!ai.result)} busy={ai.status === "loading"} done={!!ai.result}>
          {__("Rewrite more clearly with AI", "bears-accessibility")}
        </AiButton>
      )}
      <AiStatus {...ai} onRetry={() => suggest(true)} />
      {simpler && (
        <>
          <p className="bears-muted">
            {__("The content stays the same, only the wording changes: shorter sentences, everyday words. Every number, name and date is kept.", "bears-accessibility")}
          </p>
          <BeforeAfter rows={[{ before: text, after: simpler }]} />
          {plain ? (
            <ApplyButton
              label={__("Use the rewritten text", "bears-accessibility")}
              onClick={() => {
                updateBlockAttributes(block.clientId, { content: escapeHTML(simpler) });
                HighlightBlock(block, iframeBody, false);
              }}
            />
          ) : (
            <p>
              {__("This paragraph has links or formatting, which a replacement would remove. Copy the parts you like into the editor.", "bears-accessibility")}{" "}
              {navigator.clipboard && (
                <button
                  type="button"
                  className="button-link"
                  onClick={() => navigator.clipboard.writeText(simpler).then(() => setCopied(true))}
                >
                  {copied ? __("Copied", "bears-accessibility") : __("Copy the rewritten text", "bears-accessibility")}
                </button>
              )}
            </p>
          )}
        </>
      )}
      <ReviewedButton block={block} iframeBody={iframeBody} ruleId="ReadingLevel" />
    </div>
  );
};

const ReadingLevel = (block, iframeBody, ctx) => {
  if (block.name !== "core/paragraph" || isReviewed(block, "ReadingLevel")) return null;
  const text = toPlainText(block.attributes?.content);
  if (!text) return null;
  const lang = contentLanguage(ctx.doc.docText(1000));
  if (!hasLists(lang)) return null;
  const stats = readability(text, lang);
  if (!isHardToRead(stats)) return null;
  const facts = [
    [
      __("Average sentence length", "bears-accessibility"),
      sprintf(
        /* translators: %d: number of words */
        __("%d words (easy to read: under 20)", "bears-accessibility"),
        Math.round(stats.averageSentence),
      ),
    ],
  ];
  if (stats.longestSentence > Math.round(stats.averageSentence)) {
    facts.push([__("Longest sentence", "bears-accessibility"), sprintf(/* translators: %d: number of words */ __("%d words", "bears-accessibility"), stats.longestSentence)]);
  }
  if (stats.ease !== null) {
    const ease = Math.round(stats.ease);
    const level =
      ease < 30
        ? __("very hard", "bears-accessibility")
        : ease < 50
          ? __("hard", "bears-accessibility")
          : ease < 60
            ? __("fairly hard", "bears-accessibility")
            : __("easy", "bears-accessibility");
    facts.push([
      __("Reading ease", "bears-accessibility"),
      sprintf(
        /* translators: 1: e.g. "very hard", 2: score from 0 to 100 */
        __("%1$s (%2$d of 100; 60 or more is easy)", "bears-accessibility"),
        level,
        ease,
      ),
    ]);
  }
  return {
    severity: SEVERITY.SUGGESTION,
    what: "",
    facts,
    why: __(
      "Long sentences and difficult words are hard for many readers: people with reading or learning difficulties, those reading in a second language, or anyone reading on a phone. Simple text reaches more people.",
      "bears-accessibility",
    ),
    fixComponent: <FixComponent block={block} iframeBody={iframeBody} lang={lang} text={text} />,
    block,
  };
};
ReadingLevel.usesContext = true;

export default ReadingLevel;

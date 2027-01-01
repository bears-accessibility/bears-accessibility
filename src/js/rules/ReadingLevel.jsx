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
import { __, _n, sprintf } from "@wordpress/i18n";
import { useSelect } from "@wordpress/data";
import { createBlock } from "@wordpress/blocks";
import { TextareaControl } from "@wordpress/components";
import { escapeHTML } from "@wordpress/escape-html";
import HighlightBlock from "../HighlightBlock";
import ApplyButton from "../ApplyButton";
import ReviewedButton from "../ReviewedButton";
import WayButtons from "../WayButtons";
import AfterFix from "../BeforeAfter";
import AiButton from "../ai/AiButton";
import AiStatus from "../ai/AiStatus";
import More from "../More";
import { useAiTask } from "../ai/useAiTask";
import { contentLanguage } from "../core/language";
import { hasLists } from "../core/wordlists";
import { isReviewed, markReviewed } from "../core/reviewed";
import { isAiAvailable, SEVERITY } from "../core/settings";
import { toHtml, toPlainText, unwrapLang } from "../core/text";
import { isPlainHtml } from "../core/textedit";
import { isHardToRead, longestSentence, readability } from "../core/readability";
import { useBlockActions } from "../core/blockActions";

/**
 * Where the longest sentence could be split (no AI needed): for each split
 * point a short excerpt "…words | words…", not the whole sentence, so the card
 * stays short. The sentence itself is marked in the editor.
 */
const CONTEXT_CHARS = 45;
const excerptAround = (sentence, at) => {
  let start = Math.max(0, at - CONTEXT_CHARS);
  let end = Math.min(sentence.length, at + CONTEXT_CHARS);
  if (start > 0) start = sentence.indexOf(" ", start) + 1 || start;
  if (end < sentence.length) end = sentence.lastIndexOf(" ", end) > at ? sentence.lastIndexOf(" ", end) : end;
  return {
    before: `${start > 0 ? "…" : ""}${sentence.slice(start, at).trimEnd()}`,
    after: `${sentence.slice(at, end).trimStart()}${end < sentence.length ? "…" : ""}`,
  };
};

const SplitPoint = ({ sentence, at }) => {
  const { before, after } = excerptAround(sentence, at);
  return (
    <li>
      {before}
      <mark className="bears-split" aria-label={__("possible split", "bears-accessibility")}>
        {" | "}
      </mark>
      {after}
    </li>
  );
};

const SplitHint = ({ text, lang }) => {
  const longest = longestSentence(text, lang);
  if (!longest || longest.words <= 20 || !longest.points.length) return null;
  const [first, ...rest] = longest.points.slice(0, 4);
  return (
    <div className="bears-split-hint">
      <p>
        {sprintf(
          /* translators: %d: number of words */
          __("The longest sentence has %d words. It could be split here:", "bears-accessibility"),
          longest.words,
        )}
      </p>
      <ul>
        <SplitPoint sentence={longest.sentence} at={first} />
      </ul>
      {rest.length > 0 && (
        <More
          summary={sprintf(
            /* translators: %d: number of further places */
            _n("%d more place", "%d more places", rest.length, "bears-accessibility"),
            rest.length,
          )}
        >
          <ul>
            {rest.map((p) => (
              <SplitPoint key={p} sentence={longest.sentence} at={p} />
            ))}
          </ul>
        </More>
      )}
    </div>
  );
};

/** Longest paragraph the AI tasks take whole (characters). */
const AI_MAX_CHARS = 8000;
const tooLongText = () => __("This paragraph is too long for the AI. Split it into shorter paragraphs first.", "bears-accessibility");

/** The plain summary goes above the paragraph, so it is read first. */
const SummaryPath = ({ block, iframeBody, lang, text, page }) => {
  const ai = useAiTask("plain-summary");
  const [summary, setSummary] = useState("");
  const { insertBefore } = useBlockActions();
  const suggest = async (force = false) => {
    const result = await ai.run({ lang, text, page }, { force });
    if (result?.text) setSummary(result.text);
  };
  return (
    <>
      {isAiAvailable() && text.length > AI_MAX_CHARS && <p className="bears-muted">{tooLongText()}</p>}
      {isAiAvailable() && text.length <= AI_MAX_CHARS && (
        <AiButton describe={__("AI writes a one or two sentence summary in plain words.", "bears-accessibility")} ready={__("Check the summary before adding it.", "bears-accessibility")} onClick={() => suggest(!!ai.result)} busy={ai.status === "loading"} done={!!ai.result}>
          {__("Write the summary with AI", "bears-accessibility")}
        </AiButton>
      )}
      <AiStatus loadingText={__("Writing the summary…", "bears-accessibility")} {...ai} onRetry={() => suggest(true)} />
      <TextareaControl
        label={__("Type a short summary in plain words:", "bears-accessibility")}
        help={__("For example: “In short: the plot fee rises from 25 to 32 pounds.” It goes above the text.", "bears-accessibility")}
        rows={3}
        value={summary}
        onChange={setSummary}
      />
      <ApplyButton
        label={__("Add the summary", "bears-accessibility")}
        disabled={!summary.trim()}
        hint={__("Write the summary first.", "bears-accessibility")}
        onClick={() => {
          if (!insertBefore(block, createBlock("core/paragraph", { content: escapeHTML(summary.trim()) }))) return false;
          // The paragraph itself stays hard to read on purpose: done here.
          markReviewed(block, "ReadingLevel");
          HighlightBlock(block, iframeBody, false);
        }}
      />
    </>
  );
};

const RewritePath = ({ block, iframeBody, lang, text, page }) => {
  const { updateBlockAttributes } = useBlockActions();
  const ai = useAiTask("simplify");
  const html = toHtml(block.attributes?.content);
  const inner = unwrapLang(html);
  // A language mark around the whole text stays around the new text.
  const mark = inner === html ? null : /<span[^>]*>/i.exec(html)[0];
  // Links, formatting and line breaks would be lost: then only copy.
  const plain = isPlainHtml(inner) && !/<br/i.test(inner);
  const tooLong = text.length > AI_MAX_CHARS;
  const [copied, setCopied] = useState(false);
  const suggest = (force = false) => ai.run({ lang, text, page }, { force });
  const simpler = ai.result?.text || "";
  return (
    <>
      <SplitHint text={text} lang={lang} />
      {isAiAvailable() && tooLong && <p className="bears-muted">{tooLongText()}</p>}
      {isAiAvailable() && !tooLong && (
        <AiButton describe={__("AI rewrites it in plain words and keeps every fact.", "bears-accessibility")} ready={__("Compare the rewritten text before replacing it.", "bears-accessibility")} onClick={() => suggest(!!ai.result)} busy={ai.status === "loading"} done={!!ai.result}>
          {__("Rewrite more clearly with AI", "bears-accessibility")}
        </AiButton>
      )}
      <AiStatus loadingText={__("Rewriting the text in plain words…", "bears-accessibility")} {...ai} onRetry={() => suggest(true)} />
      {/* The bar always has its main button, as on every card: not ready yet. */}
      {!simpler && (
        <ApplyButton
          label={__("Replace the text", "bears-accessibility")}
          disabled
          hint={
            isAiAvailable()
              ? __("Let the AI rewrite it first, or change the wording in the editor.", "bears-accessibility")
              : __("Change the wording in the editor: shorter sentences, everyday words.", "bears-accessibility")
          }
          onClick={() => {}}
        />
      )}
      {simpler && (
        <>
          <AfterFix>{simpler}</AfterFix>
          <p className="bears-muted">{__("Only the wording changes; numbers, names and dates stay.", "bears-accessibility")}</p>
          {plain ? (
            <ApplyButton
              label={__("Replace the text", "bears-accessibility")}
              onClick={() => {
                const content = escapeHTML(simpler);
                updateBlockAttributes(block.clientId, { content: mark ? `${mark}${content}</span>` : content });
                HighlightBlock(block, iframeBody, false);
              }}
            />
          ) : (
            <p>
              {__("This paragraph has links or formatting, which a replacement would remove. Copy the parts you like into the editor.", "bears-accessibility")}{" "}
              {navigator.clipboard && (
                <button type="button" className="button-link" onClick={() => navigator.clipboard.writeText(simpler).then(() => setCopied(true))}>
                  {copied ? __("Copied", "bears-accessibility") : __("Copy the rewritten text", "bears-accessibility")}
                </button>
              )}
            </p>
          )}
        </>
      )}
    </>
  );
};

const FixComponent = (props) => {
  const { block, iframeBody } = props;
  const [path, setPath] = useState("rewrite");
  return (
    <div>
      <div className="bears-way-current" tabIndex={-1}>
        {path === "rewrite" ? <RewritePath {...props} /> : <SummaryPath {...props} />}
      </div>
      <WayButtons
        ways={[
          { value: "rewrite", label: __("Make the wording easier", "bears-accessibility") },
          { value: "summary", label: __("Official text: add a summary", "bears-accessibility") },
        ]}
        current={path}
        onChange={setPath}
      />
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
  const ease = stats.ease !== null ? Math.round(stats.ease) : null;
  const level =
    ease === null
      ? ""
      : ease < 30
        ? __("very hard to read", "bears-accessibility")
        : ease < 50
          ? __("hard to read", "bears-accessibility")
          : ease < 60
            ? __("fairly hard to read", "bears-accessibility")
            : __("easy to read", "bears-accessibility");
  const facts = [
    [
      __("Sentences", "bears-accessibility"),
      sprintf(
        /* translators: %d: number of words */
        __("%d words on average (easy: under 20)", "bears-accessibility"),
        Math.round(stats.averageSentence),
      ) + (level ? ` · ${level}` : ""),
    ],
  ];
  const score =
    ease === null
      ? ""
      : ` ${sprintf(
          /* translators: %d: score from 0 to 100 */
          __("Reading ease score: %d of 100 (60 or more is easy).", "bears-accessibility"),
          ease,
        )}`;
  const tips = ` ${__("Split long sentences: one thought per sentence. Use everyday words instead of technical terms, or explain them. Put the most important information first.", "bears-accessibility")}`;
  return {
    severity: SEVERITY.SUGGESTION,
    what: "",
    facts,
    why: __(
      "Long sentences and difficult words are hard for many readers: people with reading or learning difficulties, those reading in a second language, or anyone reading on a phone. Simple text reaches more people.",
      "bears-accessibility",
    ) + score + tips,
    fixComponent: <FixComponent block={block} iframeBody={iframeBody} lang={lang} text={text} page={ctx.doc.docText(1500)} />,
    block,
  };
};

export default ReadingLevel;

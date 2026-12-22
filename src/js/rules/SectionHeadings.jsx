/**
 * 1.4 – Long text without headings (WCAG 1.3.1 / 2.4.10).
 *
 * Screen reader users jump from heading to heading; a long stretch of text
 * without any heading is one big block for them. Reported on the first
 * paragraph of a stretch of at least 350 words in 5+ text blocks without a
 * heading. Rule-based fix: insert a heading before a chosen paragraph.
 * AI: proposes where headings belong and what they say.
 */
import { useState } from "@wordpress/element";
import { __, _n, sprintf } from "@wordpress/i18n";
import { CheckboxControl, SelectControl, TextControl } from "@wordpress/components";
import { useDispatch, useSelect } from "@wordpress/data";
import { createBlock } from "@wordpress/blocks";
import { escapeHTML } from "@wordpress/escape-html";
import HighlightBlock from "../HighlightBlock";
import ApplyButton from "../ApplyButton";
import ReviewedButton from "../ReviewedButton";
import AiButton from "../ai/AiButton";
import AiStatus from "../ai/AiStatus";
import { useAiTask } from "../ai/useAiTask";
import { contentLanguage } from "../core/language";
import { isReviewed } from "../core/reviewed";
import { isAiAvailable, SEVERITY } from "../core/settings";
import { truncate } from "../core/text";
import { insertedHeadingLevel, textStretches } from "../core/checks14";

const FixComponent = ({ block, iframeBody, stretch, ctx }) => {
  const level = insertedHeadingLevel(stretch.level);
  const choices = stretch.blocks.slice(1); // a heading before the first block is the previous heading's job
  const [target, setTarget] = useState(choices[Math.floor(choices.length / 2)]?.clientId || "");
  const [text, setText] = useState("");
  const [aiPicks, setAiPicks] = useState([]);
  const { insertBlocks } = useDispatch("core/block-editor");
  const { getBlockIndex, getBlockRootClientId } = useSelect((select) => select("core/block-editor"), []);
  const ai = useAiTask("section-headings");

  const insertBefore = (clientId, headingText) => {
    const root = getBlockRootClientId(clientId) || undefined;
    insertBlocks(
      createBlock("core/heading", { level, content: escapeHTML(headingText.trim()) }),
      getBlockIndex(clientId),
      root,
      false,
    );
  };

  const suggest = async (force = false) => {
    const result = await ai.run(
      {
        lang: contentLanguage(ctx.doc.docText(1000)),
        level,
        paragraphs: stretch.blocks.map((b, i) => ({ id: i, text: truncate(ctx.doc.textOf(b), 400) })),
      },
      { force },
    );
    const picks = (result?.headings || [])
      .filter((h) => h.before > 0 && h.before < stretch.blocks.length && h.text)
      .map((h) => ({ ...h, on: true }));
    setAiPicks(picks);
  };

  return (
    <div>
      <p>
        {__("Add headings that name the topic of each part.", "bears-accessibility")}
      </p>
      {isAiAvailable() && (
        <AiButton describe={__("AI reads each part and suggests a heading for it.", "bears-accessibility")} ready={__("Review or edit the suggested headings before adding them.", "bears-accessibility")} onClick={() => suggest(!!ai.result)} busy={ai.status === "loading"} done={!!ai.result}>
          {__("Suggest headings with AI", "bears-accessibility")}
        </AiButton>
      )}
      <AiStatus loadingText={__("Reading the parts and writing headings…", "bears-accessibility")} {...ai} onRetry={() => suggest(true)} />

      {aiPicks.length > 0 ? (
        <fieldset>
          <legend>{__("Headings to add", "bears-accessibility")}</legend>
          {aiPicks.map((pick, i) => (
            <CheckboxControl
              key={i}
              checked={pick.on}
              onChange={(on) => setAiPicks(aiPicks.map((p, j) => (j === i ? { ...p, on } : p)))}
              label={pick.text}
              help={sprintf(
                /* translators: %s: start of the paragraph */
                __("Before: %s", "bears-accessibility"),
                truncate(ctx.doc.textOf(stretch.blocks[pick.before]), 60),
              )}
            />
          ))}
          <ApplyButton
            label={__("Add the chosen headings", "bears-accessibility")}
            disabled={!aiPicks.some((p) => p.on)}
            hint={__("Choose at least one heading.", "bears-accessibility")}
            onClick={() => {
              // From the end, so earlier insertions do not shift later positions.
              [...aiPicks].filter((p) => p.on).sort((a, b) => b.before - a.before)
                .forEach((p) => insertBefore(stretch.blocks[p.before].clientId, p.text));
              HighlightBlock(block, iframeBody, false);
            }}
          />
        </fieldset>
      ) : (
        <>
          <SelectControl
            label={__("Choose where the heading goes:", "bears-accessibility")}
            value={target}
            options={choices.map((b) => ({
              value: b.clientId,
              label: sprintf(
                /* translators: %s: start of the paragraph */
                __("Before: %s", "bears-accessibility"),
                truncate(ctx.doc.textOf(b), 50),
              ),
            }))}
            onChange={setTarget}
          />
          <TextControl
            label={__("Type the heading:", "bears-accessibility")}
            help={__("For example: “Getting here”. Name the topic of the part that follows.", "bears-accessibility")}
            value={text}
            onChange={setText}
          />
          <ApplyButton
            label={__("Add the heading", "bears-accessibility")}
            disabled={!text.trim() || !target}
            hint={__("Write the heading first.", "bears-accessibility")}
            onClick={() => {
              insertBefore(target, text);
              setText("");
              HighlightBlock(block, iframeBody, false);
            }}
          />
        </>
      )}
      <ReviewedButton block={block} iframeBody={iframeBody} ruleId="SectionHeadings" />
    </div>
  );
};

/** Computed once per scan (the rule runs for every block). */
const cache = new WeakMap();
const stretchesOf = (doc) => {
  if (!cache.has(doc)) cache.set(doc, textStretches(doc.allBlocks, doc.parentOf, doc.textOf));
  return cache.get(doc);
};

const SectionHeadings = (block, iframeBody, ctx) => {
  const stretch = stretchesOf(ctx.doc).find((s) => s.blocks[0] === block);
  if (!stretch || isReviewed(block, "SectionHeadings")) return null;
  return {
    severity: SEVERITY.SUGGESTION,
    what: "",
    facts: [
      [
        __("Part without a heading", "bears-accessibility"),
        sprintf(
          /* translators: 1: number of words, 2: number of paragraphs */
          _n("%1$d words, %2$d paragraph", "%1$d words, %2$d paragraphs", stretch.units, "bears-accessibility"),
          stretch.words,
          stretch.units,
        ),
      ],
      [__("Recommended", "bears-accessibility"), __("a heading about every 300 words", "bears-accessibility")],
    ],
    why: __(
      "Screen reader users move through a page by its headings, and everyone scans headings to find what they need. A long text without headings has to be read from the start.",
      "bears-accessibility",
    ),
    fixComponent: <FixComponent block={block} iframeBody={iframeBody} stretch={stretch} ctx={ctx} />,
    block,
    blocks: stretch.blocks,
  };
};
SectionHeadings.usesContext = true;

export default SectionHeadings;

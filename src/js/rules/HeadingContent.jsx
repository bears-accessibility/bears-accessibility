/**
 * R3 – Heading content (WCAG 2.4.6, 1.3.1).
 *
 * Deterministic: empty heading (error).
 * AI batch audit (whole outline in one request):
 *   vague / mismatch  → suggestion with a better heading text
 *   not_heading       → convert to paragraph
 *   should_be_heading → (PossibleHeading) paragraph styled as heading → heading
 * Heading LEVELS stay with HeadingSequence / HeadingStartAtH2.
 */
import { useState } from "@wordpress/element";
import { __, sprintf } from "@wordpress/i18n";
import { Button, SelectControl, TextControl } from "@wordpress/components";
import { useDispatch } from "@wordpress/data";
import { createBlock } from "@wordpress/blocks";
import { escapeHTML } from "@wordpress/escape-html";
import HighlightBlock from "../HighlightBlock";
import ApplyButton from "../ApplyButton";
import HeadingPreview from "../HeadingPreview";
import { dismissKey, dismissLabel, getFreshResult, STORE } from "../audit/store";
import { headingHash, looksLikeHeading } from "../audit/collectors";
import { isAiAvailable, SEVERITY } from "../core/settings";
import { toHtml, toPlainText, unwrapLang } from "../core/text";
import { isGenericHeading } from "../core/genericWords";
import { NotProblem } from "../notProblemWhen";
import { HeadingLevelsMore } from "../core/headingLevels";
import { useBlockActions } from "../core/blockActions";

const KeepButton = ({ auditKey, id, hash, label, title, when }) => {
  const { dismiss } = useDispatch(STORE);
  return (
    <NotProblem kind={when} onClick={() => dismiss(dismissKey(auditKey, id, hash), dismissLabel(title, label))} />
  );
};

const RewriteFix = ({ block, iframeBody, result, hash, excerpt }) => {
  const [text, setText] = useState(result.suggestion || "");
  const { updateBlockAttributes } = useBlockActions();
  return (
    <div className="bears-link-fix">
      {result.reason && <p className="bears-ai-reason">{result.reason}</p>}
      {/* AI: pick one of a few headings, then edit it if needed. */}
      {[result.suggestion, ...(result.alternatives || [])].filter(Boolean).length > 1 && (
        <div className="bears-chips" role="group" aria-label={__("Suggested headings", "bears-accessibility")}>
          {[result.suggestion, ...(result.alternatives || [])].filter(Boolean).map((s) => (
            <Button key={s} variant="secondary" size="compact" className="bears-chip-option" aria-pressed={text === s} onClick={() => setText(s)}>
              {s}
            </Button>
          ))}
        </div>
      )}
      <TextControl
        __nextHasNoMarginBottom
        label={__("Type a new heading that names the topic of the section:", "bears-accessibility")}
        placeholder={__("For example: Volunteering", "bears-accessibility")}
        help={
          excerpt
            ? sprintf(/* translators: %s: start of the section */ __("The section starts: “%s”", "bears-accessibility"), excerpt)
            : undefined
        }
        value={text}
        onChange={setText}
      />
      {text.trim() && (
        <HeadingPreview
          from={{ level: block.attributes.level, text: block.attributes.content }}
          to={{ level: block.attributes.level, text: escapeHTML(text.trim()) }}
        />
      )}
      <ApplyButton
        label={__("Replace the heading", "bears-accessibility")}
        disabled={!text.trim()}
        hint={__("Write the new heading first.", "bears-accessibility")}
        onClick={() => {
          updateBlockAttributes(block.clientId, { content: escapeHTML(text.trim()) });
          HighlightBlock(block, iframeBody, false);
        }}
      />
      <KeepButton auditKey="headings" id={block.clientId} hash={hash} label={toPlainText(block.attributes?.content)} title={__("This heading is too vague", "bears-accessibility")} when="heading:vague" />
    </div>
  );
};

const ToParagraphFix = ({ block, iframeBody, result, hash, remove = false }) => {
  const { replaceBlock, removeBlock } = useBlockActions();
  return (
    <div className="bears-link-fix">
      {result?.reason && <p className="bears-ai-reason">{result.reason}</p>}
      {remove ? (
        <p>
          {__(
            "An empty heading is announced as a heading with no name. Remove it, or type the heading text in the editor.",
            "bears-accessibility",
          )}
        </p>
      ) : (
        <HeadingPreview
          from={{ level: block.attributes.level, text: block.attributes.content }}
          to={{ level: 0, text: block.attributes.content }}
        />
      )}
      <ApplyButton
        label={
          remove
            ? __("Remove the empty heading", "bears-accessibility")
            : __("Make it a paragraph", "bears-accessibility")
        }
        onClick={() => {
          HighlightBlock(block, iframeBody, false);
          if (remove) removeBlock(block.clientId, false);
          else
            replaceBlock(
              block.clientId,
              createBlock("core/paragraph", { content: toHtml(block.attributes.content) }),
            );
        }}
      />
      {hash && <KeepButton auditKey="headings" id={block.clientId} hash={hash} label={toPlainText(block.attributes?.content)} title={__("This text does not look like a heading", "bears-accessibility")} when="heading:not_heading" />}
    </div>
  );
};

/** Level choices with words, not just H2–H6: what the new section belongs to. */
const levelOptions = (previous) => {
  const top = Math.min(6, (previous?.level || 1) + 1);
  const out = [];
  for (let l = 2; l <= Math.max(2, top); l++) {
    let label;
    if (l === 2) label = __("H2 – new main section", "bears-accessibility");
    else if (previous && l === previous.level + 1)
      label = sprintf(/* translators: 1: level, 2: previous heading */ __("H%1$d – part of “%2$s”", "bears-accessibility"), l, previous.text);
    else if (previous && l === previous.level)
      label = sprintf(/* translators: 1: level, 2: previous heading */ __("H%1$d – same level as “%2$s”", "bears-accessibility"), l, previous.text);
    else label = `H${l}`;
    out.push({ label, value: String(l) });
  }
  return out;
};

const ToHeadingFix = ({ block, iframeBody, result, hash, previous }) => {
  const options = levelOptions(previous);
  const fallback = previous && previous.level >= 2 ? previous.level : 2;
  const suggested = Math.min(Number(result?.suggested_level || fallback), Number(options[options.length - 1].value));
  const [level, setLevel] = useState(String(suggested));
  const { replaceBlock } = useBlockActions();
  return (
    <div className="bears-link-fix">
      {result?.reason && <p className="bears-ai-reason">{result.reason}</p>}
      <SelectControl
        __nextHasNoMarginBottom
        label={__("Choose the heading level:", "bears-accessibility")}
        value={level}
        options={options}
        onChange={setLevel}
      />
      <HeadingPreview
        from={{ level: 0, text: block.attributes.content }}
        to={{ level: Number(level), text: block.attributes.content }}
        previous={previous}
      />
      <HeadingLevelsMore />
      <ApplyButton
        label={__("Turn it into a heading", "bears-accessibility")}
        onClick={() => {
          HighlightBlock(block, iframeBody, false);
          // Strip the bold wrapper: the heading style replaces it.
          const full = toHtml(block.attributes.content);
          const inner = unwrapLang(full);
          const plain = inner.trim().replace(/^<(strong|b)>([\s\S]*)<\/\1>$/i, "$2");
          // Keep a language span around the text ("Mark the content as …").
          const html = inner === full ? plain : full.replace(inner, plain);
          replaceBlock(block.clientId, createBlock("core/heading", { level: Number(level), content: html }));
        }}
      />
      <KeepButton auditKey="headings" id={block.clientId} hash={hash} label={toPlainText(block.attributes?.content)} title={__("This paragraph looks like a heading", "bears-accessibility")} when="heading:should_be_heading" />
    </div>
  );
};

const WHY = __(
  "Screen reader users navigate by headings. A heading must describe the topic of the content that follows it, and visual titles must be marked up as headings.",
  "bears-accessibility",
);

const HeadingContent = (block, iframeBody, ctx) => {
  if (block.name !== "core/heading") return null;

  if (!ctx.doc.textOf(block)) {
    return {
      severity: SEVERITY.ERROR,
      what: __("This heading is empty.", "bears-accessibility"),
      why: WHY,
      fixComponent: <ToParagraphFix block={block} iframeBody={iframeBody} remove />,
      block,
    };
  }

  const hash = headingHash(ctx.doc, block);
  const result = getFreshResult(ctx.audit, "headings", block.clientId, hash);
  if (!result) {
    // Rule-based base list: catch-all words ("Other", "Egyéb", "Sonstiges"…)
    // never describe a section, with or without AI.
    if (
      isGenericHeading(ctx.doc.textOf(block)) &&
      !ctx.audit.dismissed?.[dismissKey("headings", block.clientId, hash)]
    ) {
      return {
        severity: SEVERITY.SUGGESTION,
        what: sprintf(
          /* translators: %s: heading text */
          __("The heading “%s” is too vague to describe its section.", "bears-accessibility"),
          ctx.doc.textOf(block),
        ),
        why: WHY,
        fixComponent: (
          <RewriteFix block={block} iframeBody={iframeBody} result={{ suggestion: "" }} hash={hash} excerpt={ctx.doc.sectionExcerpt(block, 70)} />
        ),
        block,
      };
    }
    return null;
  }

  if (result.verdict === "not_heading") {
    return {
      source: "ai",
      severity: SEVERITY.WARNING,
      what: __("This text does not look like a section heading.", "bears-accessibility"),
      why: WHY,
      fixComponent: <ToParagraphFix block={block} iframeBody={iframeBody} result={result} hash={hash} />,
      block,
    };
  }

  return {
    source: "ai",
    severity: SEVERITY.SUGGESTION,
    what:
      result.verdict === "mismatch"
        ? __("The heading does not match the content below it.", "bears-accessibility")
        : sprintf(
            /* translators: %s: heading text */
            __("The heading “%s” is too vague to describe its section.", "bears-accessibility"),
            ctx.doc.textOf(block),
          ),
    why: WHY,
    fixComponent: <RewriteFix block={block} iframeBody={iframeBody} result={result} hash={hash} excerpt={ctx.doc.sectionExcerpt(block, 70)} />,
    block,
  };
};
HeadingContent.usesContext = true;

/** Paragraph that is visually a heading (Equalize Digital: possible_heading). */
export const PossibleHeading = (block, iframeBody, ctx) => {
  if (block.name !== "core/paragraph" || !looksLikeHeading(block, ctx.doc)) return null;

  const hash = headingHash(ctx.doc, block);
  const result = getFreshResult(ctx.audit, "headings", block.clientId, hash);
  // With AI: only report what the audit confirmed. Without AI: local heuristic.
  if (isAiAvailable() ? result?.verdict !== "should_be_heading" : ctx.audit.dismissed[dismissKey("headings", block.clientId, hash)]) {
    return null;
  }

  return {
    source: isAiAvailable() ? "ai" : "rule",
    severity: SEVERITY.SUGGESTION,
    what: __("This paragraph looks like a heading but is not marked up as one.", "bears-accessibility"),
    why: WHY,
    fixComponent: <ToHeadingFix block={block} iframeBody={iframeBody} result={result} hash={hash} previous={ctx.doc.previousHeading(block)} />,
    block,
  };
};
PossibleHeading.usesContext = true;

export default HeadingContent;

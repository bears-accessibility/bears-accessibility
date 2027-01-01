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
import HighlightBlock from "../HighlightBlock";
import ApplyButton from "../ApplyButton";
import AfterFix from "../BeforeAfter";
import { dismissKey, dismissLabel, getFreshResult, STORE } from "../audit/store";
import { headingHash, looksLikeHeading } from "../audit/collectors";
import { isAiAvailable, SEVERITY } from "../core/settings";
import { isDecorativeImg, parseHtml, setInnerText, toHtml, toPlainText, unwrapLang } from "../core/text";
import { isGenericHeading } from "../core/genericWords";
import { NotProblem } from "../notProblemWhen";
import { HeadingLevelsMore } from "../core/headingLevels";
import { carriedAttributes, useBlockActions } from "../core/blockActions";

const KeepButton = ({ auditKey, id, hash, label, title, when }) => {
  const { dismiss } = useDispatch(STORE);
  return (
    <NotProblem kind={when} onClick={() => dismiss(dismissKey(auditKey, id, hash), dismissLabel(title, label))} />
  );
};

/** New words for a heading; its formatting, language mark and link stay. */
const replaceHeadingText = (html, text) => {
  const body = parseHtml(html);
  body.querySelectorAll("br").forEach((br) => br.remove());
  const links = [...body.querySelectorAll("a[href]")].filter((a) => a.textContent.trim());
  if (links.length === 1 && setInnerText(links[0], text)) {
    // One link: the heading keeps leading there.
    const outside = body.ownerDocument.createRange();
    outside.setStartBefore(body.firstChild);
    outside.setEndBefore(links[0]);
    outside.deleteContents();
    outside.setStartAfter(links[0]);
    outside.setEndAfter(body.lastChild);
    outside.deleteContents();
  } else if (!setInnerText(body, text)) body.textContent = text;
  body.querySelectorAll("a:not([id]):empty").forEach((a) => a.remove());
  return body.innerHTML;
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
        <AfterFix>{text.trim()}</AfterFix>
      )}
      <ApplyButton
        label={__("Replace the heading", "bears-accessibility")}
        disabled={!text.trim()}
        hint={__("Write the new heading first.", "bears-accessibility")}
        onClick={() => {
          updateBlockAttributes(block.clientId, { content: replaceHeadingText(toHtml(block.attributes?.content), text.trim()) });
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
      ) : null}
      <ApplyButton
        label={
          remove
            ? __("Remove the empty heading", "bears-accessibility")
            : __("Make it a paragraph", "bears-accessibility")
        }
        onClick={() => {
          HighlightBlock(block, iframeBody, false);
          if (remove) return removeBlock(block.clientId, false);
          return replaceBlock(
            block.clientId,
            createBlock("core/paragraph", { ...carriedAttributes(block.attributes), content: toHtml(block.attributes.content) }),
            { keepAttributes: true },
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
          return replaceBlock(
            block.clientId,
            createBlock("core/heading", { ...carriedAttributes(block.attributes), level: Number(level), content: html }),
            { keepAttributes: true },
          );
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
    const pictures = [...parseHtml(toHtml(block.attributes?.content)).querySelectorAll("img")];
    // A picture with a text alternative names the heading, and one without is
    // reported by the picture check.
    if (pictures.some((img) => img.getAttribute("alt")?.trim() || !isDecorativeImg(img))) return null;
    return {
      severity: SEVERITY.ERROR,
      what: __("This heading is empty.", "bears-accessibility"),
      why: WHY,
      fixComponent: <ToParagraphFix block={block} iframeBody={iframeBody} remove={!pictures.length} />,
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

export default HeadingContent;

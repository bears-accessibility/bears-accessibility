/**
 * Text structure and formatting (added in 1.3).
 *
 *  PossibleList    – WCAG 1.3.1: lines or paragraphs that start with "–", "•", "1." …
 *  UnderlinedText  – WCAG 1.3.1: underlined text that is not a link
 *  EmptyParagraph  – empty paragraphs used as spacing
 *  JustifiedText   – WCAG 1.4.8: justified text
 */
import { useState } from "@wordpress/element";
import { __, _n, sprintf } from "@wordpress/i18n";
import * as components from "@wordpress/components";
import { alignLeft, alignCenter, alignRight } from "@wordpress/icons";
import BeforeAfter from "../BeforeAfter";

import { select } from "@wordpress/data";
import { createBlock } from "@wordpress/blocks";
import HighlightBlock from "../HighlightBlock";
import ApplyButton from "../ApplyButton";
import OptionButton from "../OptionButton";
import ReviewedButton from "../ReviewedButton";
import { SEVERITY } from "../core/settings";
import { getRichTextLocations, rawBlockHtml, setAtPath, toHtml, toPlainText } from "../core/text";
import {
  findUnderlines,
  hasJustifiedHtml,
  isEmptyParagraphHtml,
  isJustified,
  listInParagraph,
  listMarker,
  listRun,
  replaceUnderlines,
  unjustifiedAttributes,
  unjustifyHtml,
} from "../core/contentChecks";
import { isReviewed } from "../core/reviewed";
import { useBlockActions } from "../core/blockActions";
import { isVirtualId, refOf } from "../core/htmlSource";

const { Button, RadioControl } = components;

/** Following siblings of a block (same parent), starting with the block itself. */
const siblingsFrom = (clientId) => {
  const editor = select("core/block-editor");
  const root = editor.getBlockRootClientId(clientId);
  const order = editor.getBlockOrder(root || undefined);
  const start = order.indexOf(clientId);
  return start < 0 ? [] : order.slice(start).map((id) => editor.getBlock(id)).filter(Boolean);
};

const previousSibling = (clientId) => {
  const id = select("core/block-editor").getPreviousBlockClientId(clientId);
  return id ? select("core/block-editor").getBlock(id) : null;
};

const isMarkerParagraph = (block) =>
  block?.name === "core/paragraph" && !!listMarker(toPlainText(block.attributes?.content));

/* ---------------- PossibleList (1.3.1) ---------------- */

const ListPreview = ({ ordered, items }) => {
  const Tag = ordered ? "ol" : "ul";
  return (
    <div className="bears-preview">
      <span className="bears-preview__label">{__("After the fix", "bears-accessibility")}</span>
      <Tag>
        {items.map((html, i) => (
          <li key={i}>{toPlainText(html)}</li>
        ))}
      </Tag>
    </div>
  );
};

const ListFix = ({ block, iframeBody, found, clientIds }) => {
  const { replaceBlocks } = useBlockActions();
  const apply = () => {
    const list = createBlock(
      "core/list",
      { ordered: found.ordered },
      found.items.map((content) => createBlock("core/list-item", { content })),
    );
    const blocks = found.intro ? [createBlock("core/paragraph", { content: found.intro }), list] : [list];
    HighlightBlock(block, iframeBody, false);
    replaceBlocks(clientIds, blocks);
  };
  return (
    <div>
      <p>
        {isVirtualId(block.clientId)
          ? found.ordered
            ? __("Turn these lines into a numbered list.", "bears-accessibility")
            : __("Turn these lines into a bulleted list.", "bears-accessibility")
          : found.ordered
            ? __("Turn these lines into a numbered List block.", "bears-accessibility")
            : __("Turn these lines into a bulleted List block.", "bears-accessibility")}
      </p>
      <ListPreview ordered={found.ordered} items={found.items} />
      <ApplyButton label={__("Make it a list", "bears-accessibility")} onClick={apply} />
      <ReviewedButton block={block} iframeBody={iframeBody} ruleId="PossibleList" />
    </div>
  );
};

export const PossibleList = (block, iframeBody) => {
  if (block.name !== "core/paragraph" || isReviewed(block, "PossibleList")) return null;
  const html = toHtml(block.attributes?.content);

  let found = listInParagraph(html);
  let clientIds = [block.clientId];

  if (!found) {
    // A run of paragraphs, reported once, on its first paragraph.
    if (!isMarkerParagraph(block) || isMarkerParagraph(previousSibling(block.clientId))) return null;
    const siblings = siblingsFrom(block.clientId);
    const paragraphs = [];
    for (const b of siblings) {
      if (b.name !== "core/paragraph") break;
      paragraphs.push(b);
    }
    found = listRun(paragraphs.map((b) => toHtml(b.attributes?.content)));
    if (!found) return null;
    clientIds = paragraphs.slice(0, found.count).map((b) => b.clientId);
    found.intro = "";
  }

  return {
    severity: SEVERITY.WARNING,
    what: isVirtualId(block.clientId)
      ? __("This text looks like a list, but it is not marked up as one.", "bears-accessibility")
      : __("This text looks like a list, but it is not a List block.", "bears-accessibility"),
    why: __(
      "Screen readers announce a real list and how many items it has, so users know what to expect. Typed dashes or numbers are read as plain text.",
      "bears-accessibility",
    ),
    fixComponent: <ListFix block={block} iframeBody={iframeBody} found={found} clientIds={clientIds} />,
    block,
  };
};
PossibleList.usesContext = true;

/* ---------------- UnderlinedText (1.3.1) ---------------- */

const UnderlineFix = ({ block, iframeBody, texts }) => {
  const { updateBlockAttributes } = useBlockActions();
  const [style, setStyle] = useState("bold");
  const apply = () => {
    let attrs = {};
    for (const { path, html } of getRichTextLocations(block)) {
      if (!findUnderlines(html).length) continue;
      attrs = { ...attrs, ...setAtPath({ ...block.attributes, ...attrs }, path, replaceUnderlines(html, style)) };
    }
    if (block.attributes?.style?.typography?.textDecoration === "underline") {
      const typography = { ...block.attributes.style.typography };
      delete typography.textDecoration;
      attrs.style = { ...block.attributes.style, typography };
      // A whole-block underline becomes bold / italic for the whole text.
      if (style !== "none") {
        const tag = style === "bold" ? "strong" : "em";
        const html = toHtml(block.attributes?.content);
        if (html && !new RegExp(`^<${tag}>[\\s\\S]*</${tag}>$`, "i").test(html)) attrs.content = `<${tag}>${html}</${tag}>`;
      }
    }
    updateBlockAttributes(block.clientId, attrs);
    HighlightBlock(block, iframeBody, false);
  };
  const sample = texts[0] || "";
  const show = (text) => (style === "bold" ? <strong>{text}</strong> : style === "italic" ? <em>{text}</em> : text);
  return (
    <div>
      <RadioControl
        label={__("Underlined text looks like a link. If you want to emphasize it, choose another style:", "bears-accessibility")}
        selected={style}
        onChange={setStyle}
        options={[
          { value: "bold", label: <span>{__("Bold:", "bears-accessibility")} <strong>{sample}</strong></span> },
          { value: "italic", label: <span>{__("Italic:", "bears-accessibility")} <em>{sample}</em></span> },
          { value: "none", label: <span>{__("No emphasis:", "bears-accessibility")} {sample}</span> },
        ]}
      />
      {texts.length > 1 && <BeforeAfter rows={texts.slice(0, 3).map((t) => ({ before: <u>{t}</u>, after: show(t) }))} />}
      <ApplyButton
        label={
          { bold: __("Change to bold", "bears-accessibility"), italic: __("Change to italic", "bears-accessibility"), none: __("Remove the underline", "bears-accessibility") }[style]
        }
        onClick={apply}
      />
      <ReviewedButton block={block} iframeBody={iframeBody} ruleId="UnderlinedText" />
    </div>
  );
};

export const UnderlinedText = (block, iframeBody) => {
  if (block.name === "core/button" || block.name === "core/navigation-link") return null;
  if (isReviewed(block, "UnderlinedText")) return null;
  const texts = getRichTextLocations(block).flatMap(({ html }) => findUnderlines(html));
  const blockLevel = block.attributes?.style?.typography?.textDecoration === "underline";
  if (!texts.length && !blockLevel) return null;
  return {
    severity: SEVERITY.SUGGESTION,
    what: __("Underlined text that is not a link.", "bears-accessibility"),
    why: __(
      "On the web, underlined text usually means a link. Visitors may try to click it, and people with cognitive disabilities can be confused.",
      "bears-accessibility",
    ),
    fixComponent: <UnderlineFix block={block} iframeBody={iframeBody} texts={blockLevel ? [toPlainText(block.attributes?.content)] : texts} />,
    block,
    mark: blockLevel ? "" : texts[0],
  };
};
UnderlinedText.usesContext = true;

/* ---------------- EmptyParagraph ---------------- */

const isEmptyParagraph = (b) => b?.name === "core/paragraph" && isEmptyParagraphHtml(toHtml(b.attributes?.content));

const EmptyParagraphFix = ({ block, iframeBody, clientIds }) => {
  const { removeBlocks, replaceBlocks } = useBlockActions();
  return (
    <div>
      <p>
        {__(
          "Remove them; for more space, use a Spacer block (screen readers skip it).",
          "bears-accessibility",
        )}
      </p>
      <ApplyButton
        label={_n("Remove the empty paragraph", "Remove the empty paragraphs", clientIds.length, "bears-accessibility")}
        onClick={() => {
          HighlightBlock(block, iframeBody, false);
          removeBlocks(clientIds, false);
        }}
      />
      <OptionButton
        onClick={() => {
          HighlightBlock(block, iframeBody, false);
          replaceBlocks(clientIds, createBlock("core/spacer", { height: `${Math.min(clientIds.length, 4) * 24}px` }));
        }}
      >
        {__("Keep the space: use a Spacer block instead", "bears-accessibility")}
      </OptionButton>
    </div>
  );
};

/** A run of empty paragraphs next to each other in a Custom HTML block. */
const htmlRun = (block, allBlocks) => {
  const follows = (a, b) => {
    const x = refOf(a?.clientId);
    const y = refOf(b?.clientId);
    if (!x || !y || x.hostId !== y.hostId) return false;
    const parent = (ref) => ref.path.slice(0, -1).join(".");
    return parent(x) === parent(y) && y.path[y.path.length - 1] === x.path[x.path.length - 1] + 1;
  };
  let i = allBlocks.indexOf(block);
  if (isEmptyParagraph(allBlocks[i - 1]) && follows(allBlocks[i - 1], block)) return []; // reported on the first
  const run = [block];
  while (isEmptyParagraph(allBlocks[i + 1]) && follows(allBlocks[i], allBlocks[i + 1])) run.push(allBlocks[++i]);
  return run;
};

export const EmptyParagraph = (block, iframeBody, ctx) => {
  if (!isEmptyParagraph(block)) return null;
  if (isVirtualId(block.clientId)) return emptyRunProblem(block, iframeBody, htmlRun(block, ctx.doc.allBlocks));
  const editor = select("core/block-editor");
  // The paragraph being typed in, or the last one (where new text goes), is not spacing.
  if (editor.getSelectedBlockClientId() === block.clientId) return null;
  if (isEmptyParagraph(previousSibling(block.clientId))) return null; // reported on the first of a run
  const run = [];
  for (const b of siblingsFrom(block.clientId)) {
    if (!isEmptyParagraph(b)) break;
    run.push(b);
  }
  const last = run[run.length - 1];
  if (!editor.getNextBlockClientId(last.clientId)) return null;
  return emptyRunProblem(block, iframeBody, run);
};
EmptyParagraph.usesContext = true;

const emptyRunProblem = (block, iframeBody, run) => {
  if (!run.length) return null;
  return {
    severity: SEVERITY.SUGGESTION,
    title: sprintf(
      /* translators: %d: number of empty paragraphs */
      _n("%d empty paragraph is used as spacing", "%d empty paragraphs are used as spacing", run.length, "bears-accessibility"),
      run.length,
    ),
    what: __("Empty paragraphs are used as spacing.", "bears-accessibility"),
    why: __(
      "Screen readers announce each empty paragraph as \"blank\", which is confusing and slows users down.",
      "bears-accessibility",
    ),
    fixComponent: <EmptyParagraphFix block={block} iframeBody={iframeBody} clientIds={run.map((b) => b.clientId)} />,
    block,
  };
};

/* ---------------- JustifiedText (1.4.8) ---------------- */

const JustifiedFix = ({ block, iframeBody }) => {
  const { updateBlockAttributes } = useBlockActions();
  const [target, setTarget] = useState("left");
  const options = [
    { value: "left", label: __("Left (recommended)", "bears-accessibility"), icon: alignLeft },
    { value: "center", label: __("Center", "bears-accessibility"), icon: alignCenter },
    { value: "right", label: __("Right", "bears-accessibility"), icon: alignRight },
  ];
  return (
    <div>
      <fieldset className="bears-choice bears-choice--icons">
        <legend>{__("Choose how the text should be aligned:", "bears-accessibility")}</legend>
        {options.map((o) => (
          <Button
            key={o.value}
            variant="secondary"
            icon={o.icon}
            aria-pressed={target === o.value}
            onClick={() => setTarget(o.value)}
          >
            {o.label}
          </Button>
        ))}
      </fieldset>
      <p className="bears-muted bears-help">
        {__("Left alignment is recommended for longer text.", "bears-accessibility")}
      </p>
      <ApplyButton
        label={
          { left: __("Align left", "bears-accessibility"), center: __("Center the text", "bears-accessibility"), right: __("Align right", "bears-accessibility") }[target]
        }
        onClick={() => {
          let attrs = unjustifiedAttributes(block.attributes, target);
          for (const { path, html } of justifiedLocations(block)) {
            attrs = { ...attrs, ...setAtPath({ ...block.attributes, ...attrs }, path, unjustifyHtml(html, target)) };
          }
          updateBlockAttributes(block.clientId, attrs);
          HighlightBlock(block, iframeBody, false);
        }}
      />
      <ReviewedButton block={block} iframeBody={iframeBody} ruleId="JustifiedText" />
    </div>
  );
};

/** Rich text (and Classic block HTML) with inline justification. */
const justifiedLocations = (block) => {
  const locations =
    block.name === "core/freeform"
      ? [{ path: ["content"], html: rawBlockHtml(block) }]
      : getRichTextLocations(block);
  return locations.filter(({ html }) => hasJustifiedHtml(html));
};

export const JustifiedText = (block, iframeBody) => {
  if (!isJustified(block.attributes) && !justifiedLocations(block).length) return null;
  if (isReviewed(block, "JustifiedText")) return null;
  return {
    severity: SEVERITY.SUGGESTION,
    what: __("This text is justified.", "bears-accessibility"),
    why: __(
      "Justified text has uneven gaps between words. People with dyslexia find it harder to read, and the gaps can form distracting \"rivers\" of white space.",
      "bears-accessibility",
    ),
    fixComponent: <JustifiedFix block={block} iframeBody={iframeBody} />,
    block,
  };
};
JustifiedText.usesContext = true;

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
import { alignLeft, alignCenter, alignRight } from "@wordpress/icons";
import AfterFix from "../BeforeAfter";

import { select } from "@wordpress/data";
import { createBlock } from "@wordpress/blocks";
import HighlightBlock from "../HighlightBlock";
import ApplyButton from "../ApplyButton";
import WayButtons from "../WayButtons";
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
import { carriedAttributes, useBlockActions } from "../core/blockActions";
import { isVirtualId, refOf } from "../core/htmlSource";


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
    <AfterFix>
      <Tag>
        {items.map((html, i) => (
          <li key={i}>{toPlainText(html)}</li>
        ))}
      </Tag>
    </AfterFix>
  );
};

const ListFix = ({ block, iframeBody, found, clientIds }) => {
  const { replaceBlocks } = useBlockActions();
  const apply = () => {
    const { anchor, ...look } = carriedAttributes(block.attributes);
    const sources = clientIds.length > 1 ? clientIds.map((id) => select("core/block-editor").getBlock(id)) : [];
    const list = createBlock(
      "core/list",
      { ...look, ordered: found.ordered, ...(found.intro ? {} : { anchor }) },
      // A link may point to any of the paragraphs: its item keeps the name.
      found.items.map((content, i) => createBlock("core/list-item", { content, ...(i && sources[i]?.attributes.anchor ? { anchor: sources[i].attributes.anchor } : {}) })),
    );
    const blocks = found.intro ? [createBlock("core/paragraph", { ...look, anchor, content: found.intro }), list] : [list];
    HighlightBlock(block, iframeBody, false);
    return replaceBlocks(clientIds, blocks, { keepAttributes: true });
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
  return (
    <div>
      <div className="bears-way-current" tabIndex={-1}>
        <p>{__("Underlined text looks like a link. Other emphasis does not.", "bears-accessibility")}</p>
        <AfterFix>{style === "bold" ? <strong>{sample}</strong> : style === "italic" ? <em>{sample}</em> : sample}</AfterFix>
      </div>
      <ApplyButton
        label={
          { bold: __("Change to bold", "bears-accessibility"), italic: __("Change to italic", "bears-accessibility"), none: __("Remove the underline", "bears-accessibility") }[style]
        }
        onClick={apply}
      />
      <WayButtons
        ways={[
          { value: "bold", label: __("Bold", "bears-accessibility") },
          { value: "italic", label: __("Italic", "bears-accessibility") },
          { value: "none", label: __("No emphasis", "bears-accessibility") },
        ]}
        current={style}
        onChange={setStyle}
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

/* ---------------- EmptyParagraph ---------------- */

/** A paragraph that a link points to, or whose text comes from elsewhere, is not empty. */
const isEmptyParagraph = (b) =>
  b?.name === "core/paragraph" &&
  isEmptyParagraphHtml(toHtml(b.attributes?.content)) &&
  !b.attributes?.anchor &&
  !b.attributes?.metadata?.bindings;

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
          return removeBlocks(clientIds, false);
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
      <p className="bears-way-current" tabIndex={-1}>
        {{
          left: __("Left alignment is recommended for longer text.", "bears-accessibility"),
          center: __("The text will be centered.", "bears-accessibility"),
          right: __("The text will be aligned to the right.", "bears-accessibility"),
        }[target]}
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
      <WayButtons ways={options} current={target} onChange={setTarget} />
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
  // A Classic block is handled as a whole (justified wrappers too).
  if (block.hostName === "core/freeform") return null;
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

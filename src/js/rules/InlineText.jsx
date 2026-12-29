/**
 * Color (WCAG 1.4.3) and size of single words or phrases inside a text, in
 * blocks and in Custom HTML alike.
 */
import { __ } from "@wordpress/i18n";
import ContrastFix from "../ContrastFix";
import HighlightBlock from "../HighlightBlock";
import { FontSizeFix } from "./SmallFontSize";
import { isLargeText } from "../core/textSize";
import { coverBackdrop } from "../core/coverLayer";
import { SEVERITY } from "../core/settings";
import { calculateContrast } from "../ColorHelper";
import { useBlockActions } from "../core/blockActions";
import { isVirtualId, setStyle } from "../core/htmlSource";
import { measureHtmlElement } from "../core/htmlMeasure";
import { measureRun, restyleRun, styledRuns } from "../core/inlineRuns";
import { getRichTextLocations, parseHtml, setAtPath } from "../core/text";

const MAY_BE_STYLED = /<(mark|font|small)\b|\sstyle=|\sclass="[^"]*has-/i;

/** The rendered twin of each styled element of a block's text. */
const blockRuns = (block, iframeBody) => {
  const locations = getRichTextLocations(block).filter(({ html }) => MAY_BE_STYLED.test(html));
  if (!locations.length) return [];
  const wrapper = iframeBody?.querySelector(`[data-block="${block.clientId}"]`);
  if (!wrapper) return [];
  // Elements of inner blocks belong to those blocks.
  const free = styledRuns(wrapper).filter((el) => el.closest("[data-block]") === wrapper);
  return locations.flatMap(({ path, html }) =>
    styledRuns(parseHtml(html)).flatMap((source, index) => {
      const i = free.findIndex((el) => el.tagName === source.tagName && el.textContent.trim() === source.textContent.trim());
      if (i < 0) return [];
      const [el] = free.splice(i, 1);
      // On a Cover block the color behind the text cannot be read this way.
      if (coverBackdrop(el)) return [];
      return [{ ...measureRun(el, wrapper, index), path }];
    }),
  );
};

const runsOf = (block, iframeBody) =>
  isVirtualId(block.clientId) ? measureHtmlElement(block, iframeBody)?.runs || [] : blockRuns(block, iframeBody);

const useRestyle = (block, iframeBody, run) => {
  const { updateBlockAttributes } = useBlockActions();
  return (look) => {
    if (isVirtualId(block.clientId)) {
      updateBlockAttributes(block.clientId, { htmlRun: { index: run.index, ...look } });
    } else {
      const location = getRichTextLocations(block).find((l) => l.path.join(".") === run.path.join("."));
      if (!location) return;
      const body = parseHtml(location.html);
      const el = styledRuns(body)[run.index];
      if (!el) return;
      restyleRun(el, look, setStyle);
      updateBlockAttributes(block.clientId, setAtPath(block.attributes, run.path, body.innerHTML));
    }
    HighlightBlock(block, iframeBody, false);
  };
};

const ColorFix = ({ block, iframeBody, run, required, palette }) => {
  const restyle = useRestyle(block, iframeBody, run);
  return (
    <ContrastFix
      block={block}
      iframeBody={iframeBody}
      backgroundColor={run.background}
      currentColor={run.color}
      required={required}
      palette={palette}
      onApply={(color) => restyle({ color })}
    />
  );
};

const SizeFix = ({ block, iframeBody, run, presets }) => {
  const restyle = useRestyle(block, iframeBody, run);
  const element = iframeBody?.firstElementChild;
  return element ? (
    <FontSizeFix block={block} iframeBody={iframeBody} presetFontSizes={presets} element={element} onApply={(fontSize) => restyle({ fontSize })} />
  ) : null;
};

/** Stays the same when another run of the block is fixed. */
const keyOf = (ruleId, block, run, seen) => {
  const n = (seen.get(run.text) || 0) + 1;
  seen.set(run.text, n);
  return `${ruleId}:${block.clientId}:${run.text.slice(0, 60)}:${n}`;
};

export const InlineContrast = (block, iframeBody, ctx) => {
  const seen = new Map();
  return runsOf(block, iframeBody).flatMap((run) => {
    const key = keyOf("InlineContrast", block, run, seen);
    // Same colors as the whole text: the block-wide check covers it.
    if (run.color === run.base.color && run.background === run.base.background) return [];
    const large = isLargeText(run.fontSize, run.fontWeight);
    const required = large ? 3 : 4.5;
    if (calculateContrast(run.color, run.background) >= required) return [];
    return {
      key,
      what: __("Some words here have too little contrast with their background.", "bears-accessibility"),
      why: __(
        "Text is difficult to read without sufficient contrast between the text and the background, especially for those with low vision.",
        "bears-accessibility",
      ),
      fixComponent: (
        <ColorFix block={block} iframeBody={iframeBody} run={run} required={required} palette={ctx.editorSettings?.colors || []} />
      ),
      block,
      mark: run.text,
    };
  });
};

export const InlineFontSize = (block, iframeBody, ctx) => {
  const seen = new Map();
  return runsOf(block, iframeBody).flatMap((run) => {
    const key = keyOf("InlineFontSize", block, run, seen);
    if (!run.ownSize || run.fontSize >= 12 || run.fontSize === run.base.fontSize) return [];
    return {
      key,
      severity: SEVERITY.WARNING,
      what: __("Some words here are smaller than 12 px.", "bears-accessibility"),
      why: __(
        "Users with visual impairments may struggle to read very small text, so setting a minimum font size ensures that everyone, including those with disabilities, can access the content.",
        "bears-accessibility",
      ),
      fixComponent: (
        <SizeFix block={block} iframeBody={iframeBody} run={run} presets={ctx.editorSettings?.fontSizes || []} />
      ),
      block,
      mark: run.text,
    };
  });
};

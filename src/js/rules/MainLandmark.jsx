/**
 * A page template needs exactly one main content area, <main>
 * (WCAG 1.3.1 / 2.4.1, A). Checked in templates only.
 */
import { __ } from "@wordpress/i18n";
import { useDispatch } from "@wordpress/data";
import ApplyButton from "../ApplyButton";
import HighlightBlock from "../HighlightBlock";
import { SEVERITY } from "../core/settings";
import { hasMainTag } from "../core/templateChecks";
import { rawBlockHtml } from "../core/text";

const isMain = (block) =>
  block.attributes?.tagName === "main" || (block.name === "core/html" && hasMainTag(rawBlockHtml(block)));

/**
 * The block that should become <main>: the outermost group around the page
 * content (or the post list), else that block itself.
 */
const mainCandidate = (doc) => {
  const content = doc.allBlocks.find((b) => b.name === "core/post-content" || b.name === "core/query");
  if (!content) return null;
  let best = content;
  for (let p = doc.parentOf(content); p && p.name === "core/group"; p = doc.parentOf(p)) {
    // A wrapper that also holds the header or footer is not the main area.
    if ((p.innerBlocks || []).some((b) => b.name === "core/template-part")) break;
    best = p;
  }
  return best;
};

const FixComponent = ({ block, iframeBody, extra }) => {
  const { updateBlockAttributes } = useDispatch("core/block-editor");
  return (
    <div>
      <p>
        {extra
          ? __("Keep the area that holds the page content; the outlined one becomes an ordinary area.", "bears-accessibility")
          : __("The outlined area holds the page content.", "bears-accessibility")}
      </p>
      <ApplyButton
        label={extra ? __("Make it an ordinary area", "bears-accessibility") : __("Mark as main content", "bears-accessibility")}
        onClick={() => {
          updateBlockAttributes(block.clientId, { tagName: extra ? "div" : "main" });
          HighlightBlock(block, iframeBody, false);
        }}
      />
    </div>
  );
};

const WHY = () =>
  __(
    "Keyboard and screen reader users skip the header and menus by jumping to the main content. A page should have exactly one such area.",
    "bears-accessibility",
  );

const MainLandmark = (block, iframeBody, ctx) => {
  if (ctx.postType !== "wp_template") return null;
  const mains = ctx.doc.allBlocks.filter(isMain);

  if (mains.length > 1) {
    if (!mains.slice(1).includes(block) || !block.attributes?.tagName) return null;
    return {
      severity: SEVERITY.ERROR,
      title: __("There is more than one main content area", "bears-accessibility"),
      what: "",
      why: WHY(),
      fixComponent: <FixComponent block={block} iframeBody={iframeBody} extra />,
      block,
    };
  }
  if (mains.length) return null;

  const candidate = mainCandidate(ctx.doc);
  if (block !== (candidate || ctx.doc.allBlocks[0])) return null;
  return {
    severity: SEVERITY.WARNING,
    key: "MainLandmark",
    title: __("This template has no main content area", "bears-accessibility"),
    what: "",
    why: WHY(),
    fixComponent: candidate ? (
      <FixComponent block={candidate} iframeBody={iframeBody} />
    ) : (
      <p>
        {__(
          "Select the group that holds the content, then in the block settings, under Advanced, set HTML element to <main>.",
          "bears-accessibility",
        )}
      </p>
    ),
    block,
  };
};
MainLandmark.usesContext = true;
MainLandmark.scope = ["template"];

export default MainLandmark;

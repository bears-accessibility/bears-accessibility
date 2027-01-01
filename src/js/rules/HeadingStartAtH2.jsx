import { __ } from "@wordpress/i18n";
import { toPlainText } from "../core/text";
import { HeadingLevelsMore } from "../core/headingLevels";
import HighlightBlock from "../HighlightBlock";
import { SEVERITY } from "../core/settings";
import ApplyButton from "../ApplyButton";
import { isHeadingBlock } from "../core/headingBlocks";
import { useBlockActions } from "../core/blockActions";

const FixComponent = ({ block, iframeBody }) => {
  const { updateBlockAttributes } = useBlockActions();
  return (
    <div className="bears-link-fix">
      <HeadingLevelsMore />
      <ApplyButton
        label={__("Change to H2", "bears-accessibility")}
        onClick={() => {
          updateBlockAttributes(block.clientId, {
            ...block.attributes,
            level: 2,
          });
          HighlightBlock(block, iframeBody, false);
        }}
      />
    </div>
  );
};

const HeadingStartAtH2 = (block, iframeBody, ctx) => {
  if (!isHeadingBlock(block) || block.attributes.level !== 1) return null;
  // A page template without the title (e.g. "Page No Title"): one H1 belongs
  // in the content.
  const titleShown = ctx?.site?.titleShown !== false;
  if (!titleShown && ctx.doc.allBlocks.find((b) => isHeadingBlock(b) && b.attributes.level === 1) === block) return null;

  const what = __(
    "The first heading on a page should be an H2.",
    "bears-accessibility",
  );
  const why = __(
    "Webpages should only have a single H1, which is automatically used by the page's Title. The first heading in your content should be an H2.",
    "bears-accessibility",
  );

  return {
    severity: SEVERITY.WARNING,
    ...(titleShown ? {} : { title: __("This page already has a main (H1) heading", "bears-accessibility") }),
    what,
    why,
    fixComponent: <FixComponent block={block} iframeBody={iframeBody} />,
    block,
  };
};
HeadingStartAtH2.scope = ["content"];

export default HeadingStartAtH2;

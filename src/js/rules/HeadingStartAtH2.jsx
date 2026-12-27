import { __ } from "@wordpress/i18n";
import { toPlainText } from "../core/text";
import { HeadingLevelsMore } from "../core/headingLevels";
import { useDispatch } from "@wordpress/data";
import HighlightBlock from "../HighlightBlock";
import { SEVERITY } from "../core/settings";
import ApplyButton from "../ApplyButton";
import HeadingPreview from "../HeadingPreview";

const FixComponent = ({ block, iframeBody }) => {
  const { updateBlockAttributes } = useDispatch("core/block-editor");
  return (
    <div className="bears-link-fix">
      <HeadingPreview
        from={{ level: 1, text: block.attributes.content }}
        to={{ level: 2, text: block.attributes.content }}
        previous={{ level: 1, text: __("the page title", "bears-accessibility") }}
      />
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

const HeadingStartAtH2 = (block, iframeBody) => {
  const isValid = () =>
    block.name === "core/heading" && block.attributes.level === 1;

  if (!isValid()) {
    return null;
  }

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
    what,
    why,
    fixComponent: <FixComponent block={block} iframeBody={iframeBody} />,
    block,
  };
};
HeadingStartAtH2.scope = ["content"];

export default HeadingStartAtH2;

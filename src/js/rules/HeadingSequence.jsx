import { __, sprintf } from "@wordpress/i18n";
import { useDispatch } from "@wordpress/data";
import HighlightBlock from "../HighlightBlock";
import { SEVERITY } from "../core/settings";
import ApplyButton from "../ApplyButton";
import HeadingPreview from "../HeadingPreview";
import { toPlainText } from "../core/text";
import { HeadingLevelsMore } from "../core/headingLevels";

const FixComponent = ({ block, iframeBody, correctHeading, previous }) => {
  const { updateBlockAttributes } = useDispatch("core/block-editor");
  const text = block.attributes.content;
  const from = block.attributes.level;
  const name = toPlainText(text);
  return (
    <div className="bears-link-fix">
      <HeadingPreview
        from={{ level: from, text }}
        to={{ level: correctHeading, text }}
        previous={previous || { level: 1, text: __("the page title", "bears-accessibility") }}
      />
      <HeadingLevelsMore />
      <ApplyButton
        label={sprintf(/* translators: %d: heading level */ __("Change to H%d", "bears-accessibility"), correctHeading)}
        onClick={() => {
          updateBlockAttributes(block.clientId, {
            ...block.attributes,
            level: correctHeading,
          });
          HighlightBlock(block, iframeBody, false);
        }}
      />
    </div>
  );
};

const HeadingSequence = (block, iframeBody, context) => {
  let correctHeading = null;
  let previous = null;
  const isValid = () => {
    if (block.name !== "core/heading") return false;

    const currentHeading = block.attributes.level;
    if (currentHeading == 1) {
      // Not this rule's problem (HeadingStartAtH2), but it is the previous heading of the next one.
      context.lastHeading = 1;
      context.lastHeadingText = block.attributes.content;
      return false;
    }

    const lastHeading = context.lastHeading;
    previous = context.lastHeadingText ? { level: lastHeading, text: context.lastHeadingText } : null;
    let isInvalid = false;

    if (lastHeading === null) {
      // First heading of a template (part): nothing to compare it with.
    } else if (lastHeading === 1 && currentHeading !== 2) {
      correctHeading = 2;
      isInvalid = true;
    }

    if (lastHeading !== null && currentHeading - lastHeading > 1) {
      correctHeading = lastHeading + 1;
      isInvalid = true;
    }

    context.lastHeading = currentHeading;
    context.lastHeadingText = block.attributes.content;

    if (isInvalid) return true;
    return false;
  };

  if (!isValid()) {
    return null;
  }

  const what = __(
    "Heading levels should not be skipped.",
    "bears-accessibility",
  );
  const why = __(
    "Sighted users browse web pages quickly, looking for large or bolded headings. Screen reader users rely on headers for contextual understanding. Headers should use the proper structure, skipping levels can cause confusion.",
    "bears-accessibility",
  );

  return {
    severity: SEVERITY.WARNING,
    what,
    why,
    fixComponent: (
      <FixComponent
        block={block}
        iframeBody={iframeBody}
        correctHeading={correctHeading}
        previous={previous}
      />
    ),
    block,
  };
};

export default HeadingSequence;

import { __, sprintf } from "@wordpress/i18n";
import HighlightBlock from "../HighlightBlock";
import { SEVERITY } from "../core/settings";
import ApplyButton from "../ApplyButton";
import { HeadingLevelsMore } from "../core/headingLevels";
import { headingContent, isHeadingBlock } from "../core/headingBlocks";
import { useBlockActions } from "../core/blockActions";

const FixComponent = ({ block, iframeBody, correctHeading, previous }) => {
  const { updateBlockAttributes } = useBlockActions();
  const from = block.attributes.level;
  return (
    <div className="bears-link-fix">
      <p>
        {previous
          ? sprintf(/* translators: 1: this heading level, 2: previous heading level, 3: expected level */ __("This heading is H%1$d, but after an H%2$d comes H%3$d.", "bears-accessibility"), from, previous.level, correctHeading)
          : sprintf(/* translators: 1: this heading level, 2: expected level */ __("This heading is H%1$d, but under the page title comes H%2$d.", "bears-accessibility"), from, correctHeading)}
      </p>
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

const HeadingSequence = (block, iframeBody, ctx) => {
  const context = ctx.headings;
  let correctHeading = null;
  let previous = null;
  const isValid = () => {
    if (!isHeadingBlock(block)) return false;

    const currentHeading = block.attributes.level || 3;
    if (currentHeading == 1) {
      // Not this rule's problem (HeadingStartAtH2), but it is the previous heading of the next one.
      context.lastHeading = 1;
      context.lastHeadingText = headingContent(block);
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
    context.lastHeadingText = headingContent(block);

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

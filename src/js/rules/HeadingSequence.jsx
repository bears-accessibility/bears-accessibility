import { __, _n, sprintf } from "@wordpress/i18n";
import HighlightBlock from "../HighlightBlock";
import OptionButton from "../OptionButton";
import { SEVERITY } from "../core/settings";
import ApplyButton from "../ApplyButton";
import { HeadingLevelsMore } from "../core/headingLevels";
import { headingContent, isHeadingBlock } from "../core/headingBlocks";
import { useBlockActions } from "../core/blockActions";

/**
 * The headings that belong to this one: the following ones of the same level
 * and under it, up to the next heading of a higher level. They move together.
 */
const followersOf = (blocks, block, level) => {
  const followers = [];
  for (let i = blocks.indexOf(block) + 1; i > 0 && i < blocks.length; i++) {
    const next = blocks[i];
    if (next.name === "core/post-content" || next.name === "core/query") break;
    if (!isHeadingBlock(next)) continue;
    if ((next.attributes.level || 3) < level) break;
    followers.push(next);
  }
  return followers;
};

const FixComponent = ({ block, iframeBody, correctHeading, previous, followers }) => {
  const { updateBlockAttributes, updateMany } = useBlockActions();
  const from = block.attributes.level || 3;
  return (
    <div className="bears-link-fix">
      <p>
        {previous
          ? sprintf(/* translators: 1: this heading level, 2: previous heading level, 3: expected level */ __("This heading is H%1$d, but after an H%2$d comes H%3$d.", "bears-accessibility"), from, previous.level, correctHeading)
          : sprintf(/* translators: 1: this heading level, 2: expected level */ __("This heading is H%1$d, but under the page title comes H%2$d.", "bears-accessibility"), from, correctHeading)}
      </p>
      {followers.length > 0 && (
        <p>
          {sprintf(
            /* translators: %d: number of headings */
            _n(
              "The %d heading after it that belongs to it moves up too.",
              "The %d headings after it that belong to it move up too.",
              followers.length,
              "bears-accessibility",
            ),
            followers.length,
          )}
        </p>
      )}
      <HeadingLevelsMore />
      {followers.length > 0 && (
        <OptionButton
          onClick={() => {
            updateBlockAttributes(block.clientId, { level: correctHeading });
            HighlightBlock(block, iframeBody, false);
          }}
        >
          {__("Change only this one", "bears-accessibility")}
        </OptionButton>
      )}
      <ApplyButton
        label={sprintf(/* translators: %d: heading level */ __("Change to H%d", "bears-accessibility"), correctHeading)}
        onClick={() => {
          updateMany(
            [block, ...followers].map((b) => ({
              clientId: b.clientId,
              attributes: { level: (b.attributes.level || 3) - (from - correctHeading) },
            })),
          );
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
        followers={followersOf(ctx.doc.allBlocks, block, block.attributes.level || 3)}
      />
    ),
    block,
  };
};

export default HeadingSequence;

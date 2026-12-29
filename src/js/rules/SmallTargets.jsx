/**
 * Social icons that are smaller than 24×24 px and close to each other
 * (WCAG 2.5.8, AA). Measured in the editor canvas.
 */
import { __ } from "@wordpress/i18n";
import ApplyButton from "../ApplyButton";
import HighlightBlock from "../HighlightBlock";
import ReviewedButton from "../ReviewedButton";
import { SEVERITY } from "../core/settings";
import { crowdedSmallTargets } from "../core/checks18";
import { isReviewed } from "../core/reviewed";
import { useBlockActions } from "../core/blockActions";

const FixComponent = ({ block, iframeBody }) => {
  const { updateBlockAttributes } = useBlockActions();
  return (
    <div>
      <p>{__("The button sets the icons to the normal size, so they are easier to hit.", "bears-accessibility")}</p>
      <ApplyButton
        label={__("Make the icons normal size", "bears-accessibility")}
        onClick={() => {
          updateBlockAttributes(block.clientId, { size: "has-normal-icon-size" });
          HighlightBlock(block, iframeBody, false);
        }}
      />
      <ReviewedButton block={block} iframeBody={iframeBody} ruleId="SmallTargets" />
    </div>
  );
};

const SmallTargets = (block, iframeBody) => {
  if (block.name !== "core/social-links" || isReviewed(block, "SmallTargets")) return null;
  const wrapper = iframeBody?.querySelector(`[data-block="${block.clientId}"]`);
  if (!wrapper) return null;
  const rects = [...wrapper.querySelectorAll(".wp-block-social-link-anchor")].map((el) => el.getBoundingClientRect());
  // With the normal size already set, a theme decides the size: nothing to offer.
  if (block.attributes?.size === "has-normal-icon-size" || !crowdedSmallTargets(rects)) return null;
  return {
    severity: SEVERITY.WARNING,
    what: "",
    why: __(
      "Icons smaller than 24 × 24 px that sit close together are hard to hit, especially with shaky hands or on a phone.",
      "bears-accessibility",
    ),
    fixComponent: <FixComponent block={block} iframeBody={iframeBody} />,
    block,
  };
};

export default SmallTargets;

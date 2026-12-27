/**
 * A header or footer template part must be rendered as <header> / <footer>
 * (WCAG 1.3.1, A). WordPress does that by default; it is lost only when
 * another HTML element was chosen.
 */
import { __ } from "@wordpress/i18n";
import { useDispatch } from "@wordpress/data";
import ApplyButton from "../ApplyButton";
import ReviewedButton from "../ReviewedButton";
import HighlightBlock from "../HighlightBlock";
import { isReviewed } from "../core/reviewed";
import { SEVERITY } from "../core/settings";
import { partAreaProblem } from "../core/templateChecks";

const FixComponent = ({ block, iframeBody, area }) => {
  const { updateBlockAttributes } = useDispatch("core/block-editor");
  return (
    <div>
      <p>
        {area === "header"
          ? __("The outlined area is the header of the page.", "bears-accessibility")
          : __("The outlined area is the footer of the page.", "bears-accessibility")}
      </p>
      <ApplyButton
        label={
          area === "header"
            ? __("Mark it as the header", "bears-accessibility")
            : __("Mark it as the footer", "bears-accessibility")
        }
        onClick={() => {
          updateBlockAttributes(block.clientId, { tagName: area });
          HighlightBlock(block, iframeBody, false);
        }}
      />
      <ReviewedButton block={block} iframeBody={iframeBody} ruleId="TemplatePartArea" />
    </div>
  );
};

const TemplatePartArea = (block, iframeBody, ctx) => {
  if (block.name !== "core/template-part") return null;
  const area = ctx.site?.areas?.[block.clientId];
  if (!partAreaProblem({ area, tagName: block.attributes?.tagName })) return null;
  if (isReviewed(block, "TemplatePartArea")) return null;
  return {
    severity: SEVERITY.WARNING,
    title:
      area === "header"
        ? __("The header is not marked as a header", "bears-accessibility")
        : __("The footer is not marked as a footer", "bears-accessibility"),
    what: "",
    facts: [[__("HTML element", "bears-accessibility"), `<${block.attributes.tagName}>`]],
    why: __(
      "Screen reader users can jump straight to the header and the footer when these are marked in the page's code.",
      "bears-accessibility",
    ),
    fixComponent: <FixComponent block={block} iframeBody={iframeBody} area={area} />,
    block,
  };
};
TemplatePartArea.usesContext = true;
TemplatePartArea.scope = ["template"];

export default TemplatePartArea;

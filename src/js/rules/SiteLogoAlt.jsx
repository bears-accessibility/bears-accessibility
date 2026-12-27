/**
 * The site logo's text alternative (WCAG 1.1.1 / 2.4.4, A). The text belongs
 * to the image in the Media Library, not to the block.
 */
import { useState } from "@wordpress/element";
import { __ } from "@wordpress/i18n";
import { TextControl } from "@wordpress/components";
import { useDispatch } from "@wordpress/data";
import ApplyButton from "../ApplyButton";
import HighlightBlock from "../HighlightBlock";
import { SEVERITY } from "../core/settings";
import { logoAltProblem } from "../core/templateChecks";

const FixComponent = ({ block, iframeBody, mediaId, siteName }) => {
  const [text, setText] = useState(siteName);
  const { saveEntityRecord } = useDispatch("core");
  const { createErrorNotice } = useDispatch("core/notices");
  return (
    <div>
      <TextControl
        label={__("Write the name of your site or organization:", "bears-accessibility")}
        help={__("Saved to the image in the Media Library at once.", "bears-accessibility")}
        value={text}
        onChange={setText}
        __nextHasNoMarginBottom
      />
      <ApplyButton
        label={__("Save the logo text", "bears-accessibility")}
        onClick={() => {
          saveEntityRecord("postType", "attachment", { id: mediaId, alt_text: text.trim() }, { throwOnError: true }).catch(
            () => createErrorNotice(__("The logo text could not be saved.", "bears-accessibility"), { type: "snackbar" }),
          );
          HighlightBlock(block, iframeBody, false);
        }}
        disabled={!text.trim()}
        hint={__("Write the text first.", "bears-accessibility")}
      />
    </div>
  );
};

const SiteLogoAlt = (block, iframeBody, ctx) => {
  if (block.name !== "core/site-logo") return null;
  const logo = ctx.site?.logo;
  if (!logo) return null; // no logo chosen, or still loading
  const problem = logoAltProblem({ alt: logo.alt, siteName: ctx.site.name });
  if (!problem) return null;
  return {
    severity: problem === "missing" ? SEVERITY.ERROR : SEVERITY.WARNING,
    title:
      problem === "missing"
        ? __("The site logo has no text alternative", "bears-accessibility")
        : __("The logo text does not name your site", "bears-accessibility"),
    what: "",
    facts: logo.alt ? [[__("Current text", "bears-accessibility"), logo.alt]] : undefined,
    why: __(
      "The logo usually links to the home page, and screen readers announce the link by the logo's text. It should be the name of the site.",
      "bears-accessibility",
    ),
    fixComponent: <FixComponent block={block} iframeBody={iframeBody} mediaId={logo.id} siteName={ctx.site.name || ""} />,
    block,
  };
};
SiteLogoAlt.usesContext = true;

export default SiteLogoAlt;

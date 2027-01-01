/**
 * Things a Classic block keeps in shortcodes, which its elements do not show:
 *
 *  ClassicAutoplay – [audio] / [video] that starts with sound by itself (1.4.2)
 *  ClassicGallery  – [gallery] pictures without a text alternative (1.1.1)
 */
import { __ } from "@wordpress/i18n";
import { ExternalLink } from "@wordpress/components";
import { useDispatch } from "@wordpress/data";
import ApplyButton from "../ApplyButton";
import ReviewedButton from "../ReviewedButton";
import HighlightBlock from "../HighlightBlock";
import { isReviewed } from "../core/reviewed";
import { SEVERITY } from "../core/settings";
import { rawBlockHtml } from "../core/text";
import { autoplayShortcodes, galleryIds, withoutAutoplay } from "../core/shortcodes";
import { useBlockActions } from "../core/blockActions";

const AutoplayFix = ({ block, iframeBody, code }) => {
  const { setHtml } = useBlockActions();
  return (
    <div>
      <p>{__("It starts by itself on the published page (not here in the editor). The player stays, so visitors can still start it.", "bears-accessibility")}</p>
      <p className="bears-muted">{code}</p>
      <ApplyButton
        label={__("Turn off autoplay", "bears-accessibility")}
        onClick={() => {
          setHtml(block.clientId, rawBlockHtml(block).split(code).join(withoutAutoplay(code)));
          HighlightBlock(block, iframeBody, false);
        }}
      />
    </div>
  );
};

export const ClassicAutoplay = (block, iframeBody) => {
  if (block.name !== "core/freeform") return null;
  return autoplayShortcodes(rawBlockHtml(block)).map((code, i) => ({
    severity: SEVERITY.ERROR,
    ruleId: "MediaAutoplay",
    key: `ClassicAutoplay:${block.clientId}:${i}`,
    what: __("This media starts playing with sound by itself.", "bears-accessibility"),
    why: __(
      "Sound that starts by itself talks over the screen reader, so its users cannot hear the page or find the button to stop it.",
      "bears-accessibility",
    ),
    fixComponent: <AutoplayFix block={block} iframeBody={iframeBody} code={code} />,
    block,
  }));
};

const GalleryFix = ({ block, iframeBody, missing }) => {
  const { invalidateResolution } = useDispatch("core");
  return (
    <div>
      <p>{__("A Classic gallery takes the text alternatives from the Media Library. Write them there, then check again.", "bears-accessibility")}</p>
      <ul className="bears-gallery-missing">
        {missing.map(({ id, src, title }) => (
          <li key={id}>
            {src && <img src={src} alt="" width="48" height="48" />}
            <ExternalLink href={`post.php?post=${id}&action=edit`}>{title || `#${id}`}</ExternalLink>
          </li>
        ))}
      </ul>
      <ReviewedButton block={block} iframeBody={iframeBody} ruleId="ClassicGallery" />
      <ApplyButton
        label={__("Check again", "bears-accessibility")}
        onClick={() => {
          missing.forEach(({ id }) => invalidateResolution("getEntityRecord", ["postType", "attachment", id]));
          return false;
        }}
      />
    </div>
  );
};

export const ClassicGallery = (block, iframeBody, ctx) => {
  if (block.name !== "core/freeform" || isReviewed(block, "ClassicGallery")) return null;
  const media = ctx.site?.galleries || {};
  const missing = galleryIds(rawBlockHtml(block))
    .filter((id) => media[id] && !media[id].alt.trim())
    .map((id) => ({ id, ...media[id] }));
  if (!missing.length) return null;
  return {
    severity: SEVERITY.WARNING,
    title: __("Pictures in this gallery have no text alternative", "bears-accessibility"),
    what: "",
    facts: [[__("Pictures without text", "bears-accessibility"), String(missing.length)]],
    why: __(
      "Screen reader users learn nothing about these pictures. Decorative pictures need no text.",
      "bears-accessibility",
    ),
    fixComponent: <GalleryFix block={block} iframeBody={iframeBody} missing={missing} />,
    block,
  };
};

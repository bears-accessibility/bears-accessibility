/**
 * 1.8.2 – the Excerpt block's "read more" link (WCAG 2.4.4).
 *
 * In a list of posts every excerpt gets the same link text, and it leads to a
 * different post each time. The Read More block says the same words and also
 * names the post for screen readers, so it is the fix.
 */
import { __ } from "@wordpress/i18n";
import { createBlock } from "@wordpress/blocks";
import ApplyButton from "../ApplyButton";
import HighlightBlock from "../HighlightBlock";
import { NotProblem } from "../notProblemWhen";
import { GENERIC_LINK_TEXTS, normalizeLinkText } from "../core/links";
import { SEVERITY } from "../core/settings";
import { hash, toPlainText } from "../core/text";
import { useBlockActions } from "../core/blockActions";
import { useDispatch } from "@wordpress/data";
import { dismissKey, dismissLabel, STORE } from "../audit/store";

const FixComponent = ({ block, iframeBody, text }) => {
  const { updateBlockAttributes, insertAfter } = useBlockActions();
  const { dismiss } = useDispatch(STORE);
  return (
    <div>
      <p>
        {__(
          "A Read More block shows the same words, and screen readers also hear the title of the post.",
          "bears-accessibility",
        )}
      </p>
      <ApplyButton
        label={__("Use a Read More block instead", "bears-accessibility")}
        onClick={() => {
          if (insertAfter(block, createBlock("core/read-more", { content: text })) === false) return false;
          updateBlockAttributes(block.clientId, { moreText: "" });
          HighlightBlock(block, iframeBody, false);
          return true;
        }}
      />
      <NotProblem
        kind="MoreLink"
        onClick={() => dismiss(dismissKey("more-link", block.clientId, hash(text)), dismissLabel(__("The link does not say which post it opens", "bears-accessibility"), text))}
      />
    </div>
  );
};

const MoreLink = (block, iframeBody, ctx) => {
  if (block.name !== "core/post-excerpt") return null;
  const text = toPlainText(block.attributes?.moreText).trim();
  if (!text || (!GENERIC_LINK_TEXTS.has(normalizeLinkText(text)) && /[\p{L}\p{N}]/u.test(text))) return null;
  if (ctx.audit.dismissed[dismissKey("more-link", block.clientId, hash(text))]) return null;
  return {
    severity: SEVERITY.WARNING,
    title: __("The link does not say which post it opens", "bears-accessibility"),
    what: "",
    facts: [[__("Link text", "bears-accessibility"), text]],
    why: __(
      "In a list of posts, screen reader users hear the same link again and again.",
      "bears-accessibility",
    ),
    fixComponent: <FixComponent block={block} iframeBody={iframeBody} text={text} />,
    block,
  };
};

export default MoreLink;

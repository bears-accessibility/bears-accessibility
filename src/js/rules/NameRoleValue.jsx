/**
 * WCAG 4.1.2 Name, Role, Value (added in 1.3).
 *
 *  LinkDestination – a link or button that goes nowhere (no address, "#", javascript:)
 *  EmbedTitle      – embedded content (iframe in a Custom HTML / Classic block) without a title
 */
import { useState } from "@wordpress/element";
import { __, sprintf } from "@wordpress/i18n";
import { Button, TextControl } from "@wordpress/components";
import { useDispatch } from "@wordpress/data";
import HighlightBlock from "../HighlightBlock";
import ApplyButton from "../ApplyButton";
import { SEVERITY } from "../core/settings";
import { getRichTextLocations, setAtPath, toHtml, toPlainText } from "../core/text";
import { findDeadLinks, findUntitledIframes, setIframeTitle, setLinkHref, unwrapLink } from "../core/contentChecks";

/** "example.com/page" → "https://example.com/page"; keeps /path, #anchor, mailto:, tel:. */
export const normalizeUrl = (value) => {
  const v = (value || "").trim();
  if (!v || /^([a-z][a-z0-9+.-]*:|\/|#|\?)/i.test(v)) return v;
  return `https://${v}`;
};
const isUsableUrl = (v) => !!v && v !== "#" && !/^javascript:/i.test(v);

/* ---------------- LinkDestination ---------------- */

const LinkDestinationFix = ({ block, iframeBody, link }) => {
  const [url, setUrl] = useState("");
  const { updateBlockAttributes } = useDispatch("core/block-editor");
  const target = normalizeUrl(url);

  const update = (transform) => {
    if (link.button) {
      updateBlockAttributes(block.clientId, { url: target });
    } else {
      const current = getRichTextLocations(block).find((l) => l.path.join(".") === link.path.join("."));
      if (!current) return;
      updateBlockAttributes(block.clientId, setAtPath(block.attributes, link.path, transform(current.html)));
    }
    HighlightBlock(block, iframeBody, false);
  };

  return (
    <div>
      <p>
        {link.button
          ? __("Where should this button take visitors?", "bears-accessibility")
          : __("Where should this link take visitors?", "bears-accessibility")}
      </p>
      <TextControl
        label={__("Link address", "bears-accessibility")}
        placeholder="https://"
        type="url"
        value={url}
        onChange={setUrl}
        __nextHasNoMarginBottom
      />
      <ApplyButton
        label={__("Set the link address", "bears-accessibility")}
        onClick={() => update((html) => setLinkHref(html, link.index, target))}
        disabled={!isUsableUrl(target)}
        hint={__("Enter the address the link should open.", "bears-accessibility")}
      />
      {!link.button && (
        <p>
          <Button variant="secondary" onClick={() => update((html) => unwrapLink(html, link.index))}>
            {__("It should not be a link: keep only the text", "bears-accessibility")}
          </Button>
        </p>
      )}
    </div>
  );
};

export const LinkDestination = (block, iframeBody) => {
  const dead = [];
  if (block.name === "core/button") {
    const text = toPlainText(block.attributes?.text);
    if (text && !isUsableUrl((block.attributes?.url || "").trim())) dead.push({ button: true, text, key: "button" });
  }
  for (const { path, html } of getRichTextLocations(block)) {
    if (!html.includes("<a")) continue;
    for (const l of findDeadLinks(html)) dead.push({ ...l, path, key: `${path.join(".")}:${l.index}` });
  }
  return dead.map((link) => ({
    severity: SEVERITY.ERROR,
    key: `LinkDestination:${block.clientId}:${link.key}`,
    title: link.button
      ? __("This button does not lead anywhere", "bears-accessibility")
      : __("This link does not lead anywhere", "bears-accessibility"),
    what: __("Link without an address.", "bears-accessibility"),
    why: __(
      "A link without an address cannot be reached with the keyboard, and screen readers may not announce it as a link, or announce a link that does nothing.",
      "bears-accessibility",
    ),
    fixComponent: <LinkDestinationFix block={block} iframeBody={iframeBody} link={link} />,
    block,
    mark: link.button ? "" : link.text,
  }));
};
LinkDestination.usesContext = true;

/* ---------------- EmbedTitle ---------------- */

const hostOf = (src) => {
  try {
    return new URL(src, window.location.href).hostname.replace(/^www\./, "");
  } catch (e) {
    return "";
  }
};

const EmbedTitleFix = ({ block, iframeBody, frame }) => {
  const [title, setTitle] = useState("");
  const { updateBlockAttributes } = useDispatch("core/block-editor");
  const host = hostOf(frame.src);
  return (
    <div>
      <p>
        {host
          ? sprintf(
              /* translators: %s: web site, e.g. youtube.com */
              __("Describe in a few words what this embedded content from %s is, e.g. \"Map of our office\" or \"Video: how to apply\".", "bears-accessibility"),
              host,
            )
          : __("Describe in a few words what this embedded content is, e.g. \"Map of our office\" or \"Video: how to apply\".", "bears-accessibility")}
      </p>
      <TextControl
        label={__("Title of the embedded content", "bears-accessibility")}
        value={title}
        onChange={setTitle}
        __nextHasNoMarginBottom
      />
      <ApplyButton
        onClick={() => {
          updateBlockAttributes(block.clientId, {
            content: setIframeTitle(toHtml(block.attributes?.content), frame.index, title.trim()),
          });
          HighlightBlock(block, iframeBody, false);
        }}
        disabled={!title.trim()}
        hint={__("Write a title first.", "bears-accessibility")}
      />
    </div>
  );
};

export const EmbedTitle = (block, iframeBody) => {
  if (block.name !== "core/html" && block.name !== "core/freeform") return null;
  const html = toHtml(block.attributes?.content);
  if (!/<iframe/i.test(html)) return null;
  return findUntitledIframes(html).map((frame) => ({
    severity: SEVERITY.ERROR,
    key: `EmbedTitle:${block.clientId}:${frame.index}`,
    what: __("Embedded content without a title.", "bears-accessibility"),
    why: __(
      "Screen readers announce an embedded frame by its title. Without one, users hear only \"frame\" and cannot tell whether it is worth entering.",
      "bears-accessibility",
    ),
    fixComponent: <EmbedTitleFix block={block} iframeBody={iframeBody} frame={frame} />,
    block,
  }));
};
EmbedTitle.usesContext = true;

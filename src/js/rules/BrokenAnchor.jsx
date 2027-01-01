/**
 * BrokenAnchor    – a link to a place on this page that does not exist
 *                   (WCAG 2.4.4 / 2.4.1): activating it does nothing.
 * DuplicateAnchor – two places with the same name: links only reach the first.
 */
import { useState } from "@wordpress/element";
import { __, sprintf } from "@wordpress/i18n";
import { Button, ComboboxControl } from "@wordpress/components";
import ApplyButton from "../ApplyButton";
import HighlightBlock from "../HighlightBlock";
import ReviewedButton from "../ReviewedButton";
import { isReviewed } from "../core/reviewed";
import { getBlockType } from "@wordpress/blocks";
import { requestRecheck } from "../core/recheck";
import { SEVERITY } from "../core/settings";
import { anchorExists, hashLinks, htmlIds, removeLinks, sameWords, setHref, slugify } from "../core/checks18";
import { textFields, writeFields } from "../core/textFields";
import { rawBlockHtml, toPlainText, truncate } from "../core/text";
import { normalizeWords } from "../core/genericWords";
import { useBlockActions } from "../core/blockActions";

/** Blocks whose content (and anchors) BEARS cannot see. */
const UNSEEN = new Set(["core/shortcode", "core/post-content", "core/block", "core/template-part"]);
const HEADINGS = new Set(["core/heading", "core/accordion-heading"]);

const cache = new WeakMap();
const anchorsOf = (doc) => {
  if (!cache.has(doc)) {
    const anchors = new Set();
    let complete = true;
    for (const block of doc.allBlocks) {
      if (block.attributes?.anchor) anchors.add(block.attributes.anchor);
      if (UNSEEN.has(block.name)) complete = false;
      const html = block.name === "core/html" || block.name === "core/freeform"
        ? rawBlockHtml(block)
        : textFields(block).map((f) => f.html).join(" ");
      htmlIds(html).forEach((id) => anchors.add(id));
    }
    cache.set(doc, { anchors, complete });
  }
  return cache.get(doc);
};

const headingText = (block) => toPlainText(block.attributes?.content ?? block.attributes?.title).trim();

const FixComponent = ({ block, iframeBody, href, linkText, headings, others, anchors, fields }) => {
  const { updateBlockAttributes } = useBlockActions();
  const guess = headings.find((h) => sameWords(headingText(h), linkText));
  const [target, setTarget] = useState(guess ? guess.clientId : "");
  const isUrl = block.attributes?.url === href;
  const change = (to) => {
    updateBlockAttributes(block.clientId, isUrl ? { url: to } : writeFields(block, fields, (html) => (to ? setHref(html, href, to) : removeLinks(html, href))));
    HighlightBlock(block, iframeBody, false);
  };
  const apply = () => {
    if (target.startsWith("#")) return change(target);
    const heading = headings.find((h) => h.clientId === target);
    let anchor = heading.attributes.anchor;
    if (!anchor) {
      const base = slugify(headingText(heading)) || "section";
      anchor = base;
      for (let n = 2; anchors.has(anchor); n++) anchor = `${base}-${n}`;
      updateBlockAttributes(heading.clientId, { anchor });
    }
    change(`#${anchor}`);
  };
  // Headings that share words with the link text come first.
  const linkWords = normalizeWords(linkText).split(" ").filter((w) => w.length > 2);
  const score = (h) => {
    const words = normalizeWords(headingText(h)).split(" ");
    return linkWords.filter((w) => words.includes(w)).length;
  };
  const ranked = [...headings].sort((a, b) => score(b) - score(a));
  const options = [
    ...ranked.map((h) => ({ value: h.clientId, label: truncate(headingText(h), 60) })),
    ...others.map((b) => ({
      value: `#${b.attributes.anchor}`,
      label: `${getBlockType(b.name)?.title || b.name}: #${b.attributes.anchor}`,
    })),
  ];
  return (
    <div>
      {options.length ? (
        <>
          <ComboboxControl
            label={__("Where should the link lead?", "bears-accessibility")}
            help={__("Choose a place on this page, or type to search.", "bears-accessibility")}
            value={target}
            onChange={(v) => setTarget(v || "")}
            options={options}
            __next40pxDefaultSize
            __nextHasNoMarginBottom
          />
          <ApplyButton
            label={__("Point the link there", "bears-accessibility")}
            onClick={apply}
            disabled={!target}
            hint={__("Choose a place first.", "bears-accessibility")}
          />
        </>
      ) : (
        <p>{__("Add the missing section with a heading, or remove the link.", "bears-accessibility")}</p>
      )}
      <Button
        variant="secondary"
        className="bears-remove-link"
        onClick={() => {
          change("");
          requestRecheck();
        }}
        __next40pxDefaultSize
      >
        {__("Remove the link (the text stays)", "bears-accessibility")}
      </Button>
      <ReviewedButton block={block} iframeBody={iframeBody} ruleId="BrokenAnchor" />
    </div>
  );
};

const BrokenAnchor = (block, iframeBody, ctx) => {
  const fields = textFields(block);
  const links = fields.flatMap(({ html }) => hashLinks(html));
  const url = block.attributes?.url;
  if (typeof url === "string" && url.startsWith("#")) {
    links.push({ href: url, text: toPlainText(block.attributes?.text ?? block.attributes?.label) });
  }
  if (!links.length || isReviewed(block, "BrokenAnchor")) return null;
  const { anchors, complete } = anchorsOf(ctx.doc);
  if (!complete) return null;
  const headings = ctx.doc.allBlocks.filter((b) => HEADINGS.has(b.name) && headingText(b));
  const others = ctx.doc.allBlocks.filter((b) => b.attributes?.anchor && !HEADINGS.has(b.name));
  return links
    .filter((link, i) => !anchorExists(link.href, anchors) && links.findIndex((l) => l.href === link.href) === i)
    .map((link) => ({
      key: `BrokenAnchor:${block.clientId}:${link.href}`,
      severity: SEVERITY.ERROR,
      what: "",
      facts: [[__("Target", "bears-accessibility"), link.href]],
      why: sprintf(
        /* translators: %s: link text */
        __("Nothing on this page has the name the link “%s” points to, so activating it does nothing.", "bears-accessibility"),
        truncate(link.text || link.href, 60),
      ),
      fixComponent: (
        <FixComponent block={block} iframeBody={iframeBody} href={link.href} linkText={link.text} anchors={anchors} headings={headings} others={others} fields={fields} />
      ),
      block,
      mark: link.text,
    }));
};
BrokenAnchor.scope = ["content"];

export default BrokenAnchor;

const RenameFix = ({ block, iframeBody, anchor, anchors }) => {
  const { updateBlockAttributes } = useBlockActions();
  let name = `${anchor}-2`;
  for (let n = 3; anchors.has(name); n++) name = `${anchor}-${n}`;
  return (
    <div>
      <p>
        {sprintf(
          /* translators: %s: anchor name */
          __("This one gets the name “%s”. Links to the first place keep working.", "bears-accessibility"),
          name,
        )}
      </p>
      <ApplyButton
        label={__("Give it its own name", "bears-accessibility")}
        onClick={() => {
          HighlightBlock(block, iframeBody, false);
          return updateBlockAttributes(block.clientId, { anchor: name });
        }}
      />
    </div>
  );
};

export const DuplicateAnchor = (block, iframeBody, ctx) => {
  const anchor = block.attributes?.anchor;
  if (!anchor || isReviewed(block, "DuplicateAnchor")) return null;
  const first = ctx.doc.allBlocks.find((b) => b.attributes?.anchor === anchor);
  if (first === block) return null;
  return {
    severity: SEVERITY.WARNING,
    title: __("Two places have the same anchor name", "bears-accessibility"),
    what: "",
    facts: [[__("HTML anchor", "bears-accessibility"), anchor]],
    why: __("A link to this name always goes to the first place, so the second one cannot be reached.", "bears-accessibility"),
    fixComponent: <RenameFix block={block} iframeBody={iframeBody} anchor={anchor} anchors={anchorsOf(ctx.doc).anchors} />,
    block,
  };
};
DuplicateAnchor.scope = ["content"];

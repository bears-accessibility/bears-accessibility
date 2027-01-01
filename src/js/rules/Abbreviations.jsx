/**
 * 1.4 – Abbreviation without explanation (WCAG 3.1.4, AAA – suggestion).
 *
 * An abbreviation in capitals (e.g. "KSH", "BMI") that is not explained where
 * it is first used. Explained means: the full form in brackets next to it,
 * the abbreviation in brackets after the full form, or an <abbr title>.
 * Well-known ones (PDF, URL, EU…) and Roman numerals are not reported.
 * Fix: write the full form at the first use: "Full form (ABC)".
 * AI: proposes the full form from the context.
 */
import { useState } from "@wordpress/element";
import { __, sprintf } from "@wordpress/i18n";
import { TextControl } from "@wordpress/components";
import HighlightBlock from "../HighlightBlock";
import ApplyButton from "../ApplyButton";
import ReviewedButton from "../ReviewedButton";
import AiButton from "../ai/AiButton";
import AiStatus from "../ai/AiStatus";
import { useAiTask } from "../ai/useAiTask";
import { contentLanguage } from "../core/language";
import { isReviewed } from "../core/reviewed";
import { isAiAvailable, SEVERITY, settings } from "../core/settings";
import { getRichTextLocations, quote, setAtPath, toPlainText, truncate } from "../core/text";
import { replaceTextOnce } from "../core/textedit";
import { textFields } from "../core/textFields";
import { abbreviationsIn, isExplained, isOrdinaryWord } from "../core/checks14";
import { useBlockActions } from "../core/blockActions";

/** Accordion and tab titles are text too. */
const fieldsOf = (block) =>
  block.name === "core/accordion-heading" || block.name === "core/tab-panel" ? textFields(block) : getRichTextLocations(block);

/** Plain text and HTML of the document, computed once per scan. */
const cache = new WeakMap();
const docIndex = (doc) => {
  if (cache.has(doc)) return cache.get(doc);
  const firstUse = new Map();
  const htmlParts = [];
  const names = new Set(`${settings.siteName} ${doc.postTitle || ""}`.match(/[\p{Lu}\d]{2,}/gu) || []);
  for (const block of doc.allBlocks) {
    const locations = fieldsOf(block);
    locations.forEach((l) => htmlParts.push(l.html));
    // Each field by itself: cells side by side are not a headline in capitals.
    for (const abbr of locations.flatMap((l) => abbreviationsIn(toPlainText(l.html)))) {
      // A word that is also in the site or page title is a name (a brand,
      // the organisation itself), not an abbreviation to explain.
      if (names.has(abbr)) continue;
      if (!firstUse.has(abbr)) firstUse.set(abbr, block);
    }
  }
  const text = doc.allBlocks.map((b) => doc.textOf(b)).join(" ");
  for (const abbr of [...firstUse.keys()]) {
    if (isOrdinaryWord(abbr, `${doc.postTitle || ""} ${text}`)) firstUse.delete(abbr);
  }
  const value = { firstUse, text, html: htmlParts.join(" ") };
  cache.set(doc, value);
  return value;
};

const FixComponent = ({ block, iframeBody, abbr, ctx }) => {
  const [full, setFull] = useState("");
  const [failed, setFailed] = useState(false);
  const { updateBlockAttributes } = useBlockActions();
  const ai = useAiTask("abbreviation");

  const suggest = async (force = false) => {
    const result = await ai.run(
      {
        lang: contentLanguage(ctx.doc.docText(1000)),
        abbreviation: abbr,
        text: truncate(ctx.doc.textOf(block), 800),
        heading: ctx.doc.nearestHeading(block),
      },
      { force },
    );
    if (result?.full) setFull(result.full);
  };

  const apply = () => {
    const expansion = `${full.trim()} (${abbr})`;
    // Never insert the same explanation twice.
    if (fieldsOf(block).some((l) => toPlainText(l.html).includes(expansion))) return false;
    for (const location of fieldsOf(block)) {
      const html = replaceTextOnce(location.html, abbr, expansion, { matchWord: true });
      if (html !== null) {
        updateBlockAttributes(block.clientId, setAtPath(block.attributes, location.path, html));
        HighlightBlock(block, iframeBody, false);
        return true;
      }
    }
    setFailed(true);
    return false;
  };

  return (
    <div>
      {isAiAvailable() && (
        <AiButton describe={__("AI looks for the full form in the page and in common usage.", "bears-accessibility")} ready={ai.result?.uncertain ? __("The AI is not sure. Check it before applying.", "bears-accessibility") : __("Check the suggested full form before applying it.", "bears-accessibility")} onClick={() => suggest(!!ai.result)} busy={ai.status === "loading"} done={!!ai.result}>
          {__("Find the full form with AI", "bears-accessibility")}
        </AiButton>
      )}
      <AiStatus loadingText={__("Looking for the full form…", "bears-accessibility")} {...ai} onRetry={() => suggest(true)} />
      <TextControl
        label={sprintf(
          /* translators: %s: the abbreviation, e.g. "KSH" */
          __("Type what %s stands for:", "bears-accessibility"),
          quote(abbr),
        )}
        help={sprintf(
          /* translators: 1: example full form, 2: the abbreviation */
          __("At its first use it will read: “%1$s (%2$s)”.", "bears-accessibility"),
          full.trim() || __("Full form", "bears-accessibility"),
          abbr,
        )}
        value={full}
        onChange={setFull}
      />
      {failed && (
        <p className="bears-error">
          {__("The abbreviation could not be found in the text (it may be split by formatting). Add the full form in the editor.", "bears-accessibility")}
        </p>
      )}
      <ApplyButton
        onClick={apply}
        disabled={!full.trim()}
        hint={__("Write the full form first.", "bears-accessibility")}
      />
      <ReviewedButton block={block} iframeBody={iframeBody} ruleId="Abbreviations" />
    </div>
  );
};

const Abbreviations = (block, iframeBody, ctx) => {
  if (isReviewed(block, "Abbreviations")) return null;
  const index = docIndex(ctx.doc);
  const problems = [];
  for (const [abbr, first] of index.firstUse) {
    if (first !== block || isExplained(abbr, index.text, index.html)) continue;
    problems.push({
      key: `Abbreviations:${block.clientId}:${abbr}`,
      severity: SEVERITY.SUGGESTION,
      title: sprintf(
        /* translators: %s: the abbreviation */
        __("%s is not explained", "bears-accessibility"),
        quote(abbr),
      ),
      what: "",
      why: __(
        "Not everyone knows what an abbreviation means, and screen readers may read it out letter by letter or as a word. Writing the full form at the first use helps everyone.",
        "bears-accessibility",
      ),
      fixComponent: <FixComponent block={block} iframeBody={iframeBody} abbr={abbr} ctx={ctx} />,
      block,
    });
  }
  return problems.slice(0, 3); // at most three per block, the rest after these are fixed
};

export default Abbreviations;

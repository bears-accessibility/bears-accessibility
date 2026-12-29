/**
 * "Fancy" letters made of Unicode symbols (𝗯𝗼𝗹𝗱, 𝒮𝒸𝓇𝒾𝓅𝓉, Ⓒⓘⓡⓒⓛⓔⓓ). Screen
 * readers spell them out as symbols or skip them (WCAG 1.3.1).
 */
import { __, sprintf } from "@wordpress/i18n";
import ApplyButton from "../ApplyButton";
import HighlightBlock from "../HighlightBlock";
import { SEVERITY } from "../core/settings";
import { fancyWords, formattedLetters, plainLetters } from "../core/checks18";
import { textFields, writeFields } from "../core/textFields";
import { useBlockActions } from "../core/blockActions";

/** Titles and labels stay plain: bold there is pointless or not possible. */
const PLAIN_ONLY = new Set(["core/heading", "core/button", "core/navigation-link", "core/navigation-submenu", "core/accordion-heading", "core/tab-panel"]);

const FixComponent = ({ block, iframeBody, fields, words }) => {
  const change = PLAIN_ONLY.has(block.name) ? plainLetters : formattedLetters;
  const { updateBlockAttributes } = useBlockActions();
  // Say what the eye sees (bold, italic or another style), then what it really is.
  const look = PLAIN_ONLY.has(block.name) ? "" : formattedLetters(words[0]);
  let sentence = /* translators: %s: the word written with styled letters */
    __("“%s” only looks like styled text: it is made of special symbols, not letters, so screen readers cannot read it as a word. The button changes them to real letters.", "bears-accessibility");
  if (/<strong/.test(look)) {
    sentence = /* translators: %s: the word written with styled letters */
      __("“%s” only looks bold: it is made of special symbols, not letters, so screen readers cannot read it as a word. The button changes them to real letters and keeps the bold look.", "bears-accessibility");
  } else if (/<em/.test(look)) {
    sentence = /* translators: %s: the word written with styled letters */
      __("“%s” only looks italic: it is made of special symbols, not letters, so screen readers cannot read it as a word. The button changes them to real letters and keeps the italic look.", "bears-accessibility");
  }
  return (
    <div>
      <p>{sprintf(sentence, plainLetters(words[0]))}</p>
      <ApplyButton
        label={__("Change to plain letters", "bears-accessibility")}
        onClick={() => {
          updateBlockAttributes(block.clientId, writeFields(block, fields, change));
          HighlightBlock(block, iframeBody, false);
        }}
      />
    </div>
  );
};

const UnicodeLetters = (block, iframeBody) => {
  const fields = textFields(block).filter(({ html }) => fancyWords(html).length);
  if (!fields.length) return null;
  const words = fields.flatMap(({ html }) => fancyWords(html.replace(/<[^>]*>/g, " ")));
  if (!words.length) return null;
  return {
    severity: SEVERITY.WARNING,
    what: "",
    why: __(
      "These look like styled letters but are symbols. Some screen readers spell them out or skip them, and search does not find the word. For emphasis use the Bold or Italic buttons.",
      "bears-accessibility",
    ),
    fixComponent: <FixComponent block={block} iframeBody={iframeBody} fields={fields} words={words} />,
    block,
    mark: words[0],
  };
};

export default UnicodeLetters;

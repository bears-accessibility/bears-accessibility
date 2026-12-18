/**
 * 1.4 – Instruction that relies on color, shape or position (WCAG 1.3.3, A).
 *
 * "Click the green button", "see the box on the right": blind visitors don't
 * see the color or the position, and on a phone "on the right" is often
 * below. Found with conservative phrase lists (English and Hungarian), so it is a
 * warning that can be dismissed. Fix: the author gives the name or label and
 * BEARS adds it in quotes before the noun (the color or position stays); or
 * the author rewrites the sentence. AI: guesses the name from the context.
 */
import { useState } from "@wordpress/element";
import { __, sprintf } from "@wordpress/i18n";
import { Button, TextareaControl, TextControl } from "@wordpress/components";
import { useDispatch } from "@wordpress/data";
import HighlightBlock from "../HighlightBlock";
import ApplyButton from "../ApplyButton";
import ReviewedButton from "../ReviewedButton";
import BeforeAfter from "../BeforeAfter";
import AiButton from "../ai/AiButton";
import AiStatus from "../ai/AiStatus";
import { useAiTask } from "../ai/useAiTask";
import { contentLanguage } from "../core/language";
import { isReviewed } from "../core/reviewed";
import { isAiAvailable, SEVERITY } from "../core/settings";
import { getRichTextLocations, quote, setAtPath, toPlainText } from "../core/text";
import { replaceTextOnce } from "../core/textedit";
import { splitSentences } from "../core/readability";
import { findSensoryPhrases, namesTheThing, sensoryKind, sensoryThing, withName } from "../core/wordlists";

/** The sentence that holds the phrase. */
const sentenceWith = (text, phrase) => splitSentences(text).find((s) => s.includes(phrase)) || phrase;

const FixComponent = ({ block, iframeBody, sentence, phrase, lang, ctx }) => {
  const thing = sensoryThing(phrase, lang);
  const canName = thing !== null && withName(sentence, phrase, "x", lang) !== null;
  const [mode, setMode] = useState(canName ? "name" : "rewrite");
  const [name, setName] = useState("");
  const [text, setText] = useState(sentence);
  const [failed, setFailed] = useState(false);
  const { updateBlockAttributes } = useDispatch("core/block-editor");
  const ai = useAiTask("sensory-rewrite");

  const result = mode === "name" ? (name.trim() ? withName(sentence, phrase, name, lang) : null) : text.trim();
  const stillUnnamed = mode === "rewrite" && !namesTheThing(text, lang) ? findSensoryPhrases(text, lang)[0] || null : null;

  const suggest = async (force = false) => {
    const answer = await ai.run(
      {
        lang: contentLanguage(ctx.doc.docText(1000)),
        sentence,
        phrase,
        context: ctx.doc.textOf(block).slice(0, 800),
      },
      { force },
    );
    if (mode === "name" && answer?.label) setName(answer.label);
    if (mode === "rewrite" && answer?.sentence) setText(answer.sentence);
  };
  const aiFoundNothing = ai.status === "done" && !(mode === "name" ? ai.result?.label : ai.result?.sentence);

  const apply = () => {
    for (const location of getRichTextLocations(block)) {
      const html = replaceTextOnce(location.html, sentence, result);
      if (html !== null) {
        updateBlockAttributes(block.clientId, setAtPath(block.attributes, location.path, html));
        HighlightBlock(block, iframeBody, false);
        return;
      }
    }
    setFailed(true);
    return false;
  };

  const kind = sensoryKind(phrase);
  const intro =
    kind === "color"
      ? /* translators: %s: the phrase found, e.g. "the green button" */
        __("The sentence points at something only by its color (%s). Visitors who can't see colors won't find it.", "bears-accessibility")
      : kind === "position"
        ? /* translators: %s: the phrase found, e.g. "on the right" */
          __("The sentence points at something only by where it is on the page (%s). Visitors who can't see the page won't find it.", "bears-accessibility")
        : /* translators: %s: the phrase found */
          __("The sentence points at something only by how it looks or sounds (%s). Not every visitor can see or hear it.", "bears-accessibility");
  // Before a name is typed the preview shows where it goes: „…".
  const preview = mode === "name" ? withName(sentence, phrase, name.trim() || "…", lang) : result;

  return (
    <div>
      <p>
        {sprintf(intro, quote(phrase))}{" "}
        {__("Name it too, with the text that is on it: the label of a button, the name of a field or the title of a box.", "bears-accessibility")}
      </p>
      {isAiAvailable() && (
        <AiButton onClick={() => suggest(!!ai.result)} busy={ai.status === "loading"} done={!!ai.result}>
          {mode === "name" ? __("Suggest the name with AI", "bears-accessibility") : __("Rewrite with AI", "bears-accessibility")}
        </AiButton>
      )}
      <AiStatus {...ai} onRetry={() => suggest(true)} />
      {aiFoundNothing && (
        <p className="bears-ai-reason">
          {__("The AI could not tell the name from the text. Write it yourself.", "bears-accessibility")}
        </p>
      )}

      {mode === "name" ? (
        <TextControl
          label={__("What does it say?", "bears-accessibility")}
          help={__("If nothing is written on it, give it a title or label first, or rewrite the sentence.", "bears-accessibility")}
          value={name}
          onChange={setName}
        />
      ) : (
        <>
          <TextareaControl
            label={__("How should the sentence read?", "bears-accessibility")}
            help={__("Name the thing too, not only its color or position.", "bears-accessibility")}
            value={text}
            onChange={setText}
          />
          {stillUnnamed && text.trim() !== sentence && (
            <p className="bears-ai-reason">
              {sprintf(
                /* translators: %s: the phrase still found */
                __("The sentence still gives only the position or color (%s). Add the name or label of the thing too.", "bears-accessibility"),
                quote(stillUnnamed),
              )}
            </p>
          )}
        </>
      )}

      {preview && preview !== sentence && <BeforeAfter rows={[{ before: sentence, after: preview }]} />}
      {failed && (
        <p className="bears-error">
          {__("The sentence contains links or formatting, so it could not be replaced automatically. Change it in the editor.", "bears-accessibility")}
        </p>
      )}
      <ApplyButton
        onClick={apply}
        disabled={!result || result === sentence}
        hint={mode === "name" ? __("Write the name first.", "bears-accessibility") : __("Change the sentence first.", "bears-accessibility")}
      />
      {canName && (
        <p>
          <Button variant="tertiary" onClick={() => setMode(mode === "name" ? "rewrite" : "name")}>
            {mode === "name"
              ? __("I'd rather rewrite the whole sentence", "bears-accessibility")
              : __("Just add the name instead", "bears-accessibility")}
          </Button>
        </p>
      )}
      <ReviewedButton block={block} iframeBody={iframeBody} ruleId="SensoryInstructions" />
    </div>
  );
};

const SensoryInstructions = (block, iframeBody, ctx) => {
  if (!["core/paragraph", "core/list-item", "core/quote", "core/details"].includes(block.name)) return null;
  if (isReviewed(block, "SensoryInstructions")) return null;
  const text = getRichTextLocations(block).map((l) => toPlainText(l.html)).join(" ");
  if (!text) return null;
  const lang = contentLanguage(ctx.doc.docText(1000));
  // The first phrase whose sentence does not also name the thing.
  const phrase = findSensoryPhrases(text, lang).find((p) => !namesTheThing(sentenceWith(text, p), lang));
  if (!phrase) return null;
  const sentence = sentenceWith(text, phrase);
  return {
    severity: SEVERITY.WARNING,
    what: "",
    facts: [[__("Phrase", "bears-accessibility"), quote(phrase)]],
    why: __(
      "Blind visitors don't see colors or shapes, color-blind visitors may not tell the colors apart, and on a phone things “on the right” are often below. Name the thing by its text or label too.",
      "bears-accessibility",
    ),
    fixComponent: <FixComponent block={block} iframeBody={iframeBody} sentence={sentence} phrase={phrase} lang={lang} ctx={ctx} />,
    block,
    // One card per phrase: after a fix the next phrase of the block is a new card.
    key: `SensoryInstructions:${block.clientId}:${phrase}`,
  };
};
SensoryInstructions.usesContext = true;

export default SensoryInstructions;

/**
 * R1 – Image text alternatives (WCAG 1.1.1).
 *
 * Detection is deterministic (missing alt / suspicious alt); the AI is only
 * called on demand, per image, from the fix component ("Suggest with AI").
 */
import { useState } from "@wordpress/element";
import { isFileNameText, isGenericAlt } from "../core/genericWords";
import { __, sprintf } from "@wordpress/i18n";
import {
  Button,
  CheckboxControl,
  Notice,
  TextareaControl,
} from "@wordpress/components";
import { select, useDispatch, useSelect } from "@wordpress/data";
import { getImageResult, STORE } from "../audit/store";
import { toBlock } from "../core/toBlock";
import { createBlock } from "@wordpress/blocks";
import { escapeHTML } from "@wordpress/escape-html";
import HighlightBlock from "../HighlightBlock";
import { AltLengthHint } from "../AltLengthHint";
import ApplyButton from "../ApplyButton";
import WayButtons from "../WayButtons";
import More from "../More";
import ReviewedButton from "../ReviewedButton";
import { isReviewed, markReviewed } from "../core/reviewed";
import AiStatus from "../ai/AiStatus";
import AiButton from "../ai/AiButton";
import { useAiTask } from "../ai/useAiTask";
import { isAiAvailable, SEVERITY } from "../core/settings";
import { toPlainText } from "../core/text";
import {
  IMAGE_BLOCKS,
  decorativeAttributes,
  isMarkedDecorative,
} from "../core/registerExtensions";
import { altKeyOf, buildImagePayload, imageKey, imageRefOf, isAiReadableImage } from "./image/imageContext";
import { structureLines, structureText, textBlockSpecs } from "../core/structureBlocks";
import { useBlockActions } from "../core/blockActions";


/** Image of text: how to give its text to everyone. */
/** Wrap every number (times, dates, phone numbers, prices) in <mark>. */
const NUMBER_RE = /(\+?\d[\d\s.,:\/–-]*\d|\d)/g;
const markNumbers = (text) =>
  text.split(NUMBER_RE).map((part, i) => (i % 2 ? <mark key={i}>{part}</mark> : part));

/**
 * Side by side: the image (large, opens full size) and the text the AI read
 * from it, with the numbers highlighted, so they can be checked one by one.
 */
const NumberCheck = ({ imageUrl, text, showLines }) => {
  const lines = text.split("\n").filter((l) => l.trim());
  if (!imageUrl || !lines.length) return null;
  return (
    <details className="bears-number-check" open>
      <summary>{__("Check the numbers against the image", "bears-accessibility")}</summary>
      <p className="bears-number-check__hint">
        {__(
          "The AI may misread numbers. Before applying, compare the highlighted numbers with the image – or, if you cannot see the image, with the original source (for example the document the poster was made from).",
          "bears-accessibility",
        )}
      </p>
      {/* Visual aid only: screen readers skip it (the same image is the subject
          of the card, and the text check above is what they can use). */}
      <a href={imageUrl} target="_blank" rel="noopener noreferrer" aria-hidden="true" tabIndex={-1}>
        <img src={imageUrl} alt="" />
      </a>
      {/* When the preview above already shows the text (highlighted), do not repeat it. */}
      {showLines && (
        <ul>
          {lines.map((line, i) => (
            <li key={i}>{markNumbers(line)}</li>
          ))}
        </ul>
      )}
    </details>
  );
};

const TextPreview = ({ structure }) => {
  const m = (t) => markNumbers(String(t ?? ""));
  return (
  <div className="bears-link-preview bears-text-preview">
    <span className="bears-link-preview__label">{__("After the fix:", "bears-accessibility")}</span>
    {structure.kind === "table" && (structure.intro || []).map((l, i) => <p key={`t${i}`}>{m(l)}</p>)}
    {structure.kind === "table" ? (
      <table>
        {structure.title && <caption>{structure.title}</caption>}
        <thead>
          <tr>{structure.rows[0].map((c, i) => <th key={i}>{m(c)}</th>)}</tr>
        </thead>
        <tbody>
          {structure.rows.slice(1).map((r, i) => (
            <tr key={i}>{r.map((c, j) => <td key={j}>{m(c)}</td>)}</tr>
          ))}
        </tbody>
      </table>
    ) : (
      structure.title && <strong>{structure.title}</strong>
    )}
    {structure.kind !== "table" && (structure.intro || []).map((l, i) => <p key={`i${i}`}>{m(l)}</p>)}
    {structure.kind === "list" ? (
      <ul>{structure.lines.map((l, i) => <li key={i}>{m(l)}</li>)}</ul>
    ) : (
      structure.lines.map((l, i) => <p key={i}>{m(l)}</p>)
    )}
    {(structure.outro || []).map((l, i) => <p key={`o${i}`}>{m(l)}</p>)}
  </div>
  );
};

const ROLE_LABELS = {
  decorative: __("Decorative", "bears-accessibility"),
  functional: __("Functional (link/button)", "bears-accessibility"),
  text: __("Image of text", "bears-accessibility"),
  complex: __("Complex (chart, diagram)", "bears-accessibility"),
  informative: __("Informative", "bears-accessibility"),
};

const WARNING_LABELS = {
  too_long: __("The suggestion is longer than 125 characters.", "bears-accessibility"),
  same_as_caption: __("The suggestion repeats the caption.", "bears-accessibility"),
  looks_like_filename: __("The suggestion looks like a file name.", "bears-accessibility"),
};

export const AltFixComponent = ({ block, iframeBody, ctx }) => {
  const altKey = altKeyOf(block);
  const linked = !!block.attributes?.href;
  // The last AI suggestion for this image survives card changes and reloads (stored per post).
  const key = imageKey(block, ctx.doc);
  const stored = useSelect((sel) => getImageResult(sel(STORE).getState(), key), [key]);
  const { setImageResult } = useDispatch(STORE);
  const [alt, setAlt] = useState(block.attributes?.[altKey] || stored?.alt || "");
  const [isDecor, setIsDecor] = useState(stored?.role === "decorative");
  const [longDesc, setLongDesc] = useState(stored?.long_description || "");
  const [insertLongDesc, setInsertLongDesc] = useState(!!stored?.long_description_needed);
  const [langInfo, setLangInfo] = useState(null);
  // Image of text: "page" = real text + decorative image, "below" = alt + details, "alt" = alt only.
  const [textMode, setTextMode] = useState(stored?.role === "text" && stored?.text_structure ? "page" : "below");
  const ai = useAiTask("alt-text");
  const { updateBlockAttributes, insertAfter, canInsertAfter, replaceBlocks } = useBlockActions();

  const generate = async (force = false, langOverride = null) => {
    const { payload, language } = buildImagePayload(block, ctx);
    if (langOverride) {
      // Editor chose the detected content language instead of the site language.
      payload.lang = langOverride;
      payload.lang_confident = true;
      setLangInfo({ ...language, lang: langOverride, warning: null, overridden: true });
    } else {
      setLangInfo(language);
    }
    const result = await ai.run(payload, { force });
    if (!result) return;
    setImageResult(key, result);
    setIsDecor(result.role === "decorative");
    setAlt(result.alt || "");
    setLongDesc(result.long_description || "");
    setInsertLongDesc(!!result.long_description_needed);
    setTextMode(result.role === "text" && result.text_structure ? "page" : "below");
  };

  const apply = () => {
    const r = ai.result || stored;
    if (r?.role === "text" && textMode === "replace" && r.text_structure) {
      // The image only carried text: real text takes its place.
      return replaceBlocks(block.clientId, textBlockSpecs(r.text_structure).map(toBlock));
    }
    if (r?.role === "text" && textMode === "page" && r.text_structure) {
      // The text goes on the page as real text; the picture itself becomes decorative.
      // The text first: without it the picture must keep its description.
      if (!insertAfter(block, textBlockSpecs(r.text_structure).map(toBlock))) return false;
      updateBlockAttributes(block.clientId, { ...decorativeAttributes(block, true) });
      HighlightBlock(block, iframeBody, false);
      return;
    }
    if (r?.role === "text" && textMode === "alt") {
      updateBlockAttributes(block.clientId, { ...decorativeAttributes(block, false), [altKey]: alt });
      HighlightBlock(block, iframeBody, false);
      return;
    }
    const details = !isDecor && insertLongDesc && (longDesc || (r?.role === "complex" && r.text_structure));
    // Nowhere to put the description: change nothing, say why.
    if (details && !canInsertAfter(block, [{ name: "core/details" }])) return insertAfter(block, createBlock("core/details"));
    if (isDecor) {
      updateBlockAttributes(block.clientId, decorativeAttributes(block, true));
    } else {
      // Clear every decorative flag (BEARS and core) together with the new alt.
      updateBlockAttributes(block.clientId, { ...decorativeAttributes(block, false), [altKey]: alt });
    }
    if (details) {
      // Chart data as a real data table; otherwise one paragraph per line.
      const inner =
        r?.role === "complex" && r.text_structure
          ? textBlockSpecs(r.text_structure).map(toBlock)
          : longDesc
              .split(/\n+/)
              .map((line) => line.trim())
              .filter(Boolean)
              .map((line) => createBlock("core/paragraph", { content: escapeHTML(line) }));
      insertAfter(
        block,
        createBlock(
          "core/details",
          { summary: escapeHTML(__("Detailed description of the image", "bears-accessibility")) },
          inner,
        ),
      );
    }
    HighlightBlock(block, iframeBody, false);
  };

  const r = ai.result || stored;
  const mismatch = langInfo?.warning?.startsWith("page:")
    ? (([page, content]) => ({ page, content }))(langInfo.warning.replace("page:", "").split("|content:"))
    : null;

  // "Real text on the page" makes the image decorative: alt field and checkbox don't apply.
  const textOnPage = r?.role === "text" && (textMode === "page" || textMode === "replace");

  // A file name is not a description: applying it unchanged would fix nothing.
  const fileName = !isDecor && !textOnPage && isFileNameText(alt);
  const fileNameHint = __("This is a file name. Describe what the image shows.", "bears-accessibility");

  const textWays = r?.role === "text" ? [
              ...(r.text_structure
                ? [
                    {
                      value: "page",
                      label:
                        r.text_structure.kind === "table"
                          ? __("As a table on the page; the image becomes decorative (recommended)", "bears-accessibility")
                          : __("As text on the page; the image becomes decorative (recommended)", "bears-accessibility"),
                    },
                  ]
                : []),
              // Not in a [caption]: its words would be left behind or lost.
              ...(r.text_structure && !block.attributes?.inCaption
                ? [{ value: "replace", label: __("Replace the image with the text (the image is removed)", "bears-accessibility") }]
                : []),
              { value: "below", label: __("Short alt text, full text in a details box below the image", "bears-accessibility") },
              ...(structureText(r.text_structure).length <= 125 && (r.long_description || "").length <= 125
                ? [{ value: "alt", label: __("All the text in the alt text (short text only)", "bears-accessibility") }]
                : []),
            ] : [];

  return (
    <div className="bears-fix bears-fix--alt">
      {!textOnPage && (
      <>
      <TextareaControl
        label={
          linked
            ? __("Briefly describe where the link goes or what it does:", "bears-accessibility")
            : __("Briefly describe what the image shows or what it is for:", "bears-accessibility")
        }
        value={alt}
        onChange={setAlt}
        disabled={isDecor}
        help={fileName ? <span className="bears-error">{fileNameHint}</span> : <AltLengthHint text={alt} />}
        __nextHasNoMarginBottom
      />
      {/* A link is never decoration: its image must name the destination. */}
      {!linked && (
        <CheckboxControl
          label={__("Decorative image (gives no information)", "bears-accessibility")}
          help={isDecor ? __("Screen readers will skip it.", "bears-accessibility") : undefined}
          checked={isDecor}
          onChange={(decorative) => {
            setIsDecor(decorative);
            // Overruling an AI "decorative" verdict: offer the description it wrote
            // for the informative case, so one click is enough.
            const res = ai.result || stored;
            if (!decorative && !alt.trim() && res) setAlt(res.alt || res.alt_if_informative || "");
          }}
          __nextHasNoMarginBottom
        />
      )}
      {!linked && (
        <More summary={__("When is an image decorative?", "bears-accessibility")}>
          <p>
            {__(
              "When it gives no information and is only decoration: for example a background pattern, a divider, or a mood picture whose content the text next to it already tells. Then no description is needed and screen readers skip the image.",
              "bears-accessibility",
            )}
          </p>
        </More>
      )}
      </>
      )}

      {/* Kept when the AI said "decorative", so focus is not lost and another
          suggestion can still be asked for. */}
      {isAiAvailable() && isAiReadableImage(imageRefOf(block).url) && (!isDecor || r) && (
        <AiButton describe={linked ? __("AI suggests where the link goes, from its address and the page.", "bears-accessibility") : __("AI looks at the image and suggests a short description.", "bears-accessibility")} ready={__("Review or edit the suggested description before applying it.", "bears-accessibility")} onClick={() => generate(!!r)} busy={ai.status === "loading"}>
          {r
            ? __("New suggestion with AI", "bears-accessibility")
            : __("Write it with AI", "bears-accessibility")}
        </AiButton>
      )}
      <AiStatus loadingText={__("Looking at the image and writing a description…", "bears-accessibility")} {...ai} onRetry={() => generate(true)} />

      {/* Beyond core: show WHY – role, reason, review warnings. */}
      {r && (
        <div className="bears-ai-result">
          <span className={`bears-role bears-role--${r.role}`}>{ROLE_LABELS[r.role]}</span>
          {r.reason && <p className="bears-ai-reason">{r.reason}</p>}
          {r.uncertain_role && (
            <div className="bears-role-choice">
              <p>
                {isDecor
                  ? __("The AI is not sure. Now: the image only decorates, screen readers skip it.", "bears-accessibility")
                  : __("The AI is not sure. Now: the image shows something the text does not say.", "bears-accessibility")}
              </p>
              <Button
                variant="secondary"
                className="bears-option"
                __next40pxDefaultSize
                onClick={() => {
                  const decorative = !isDecor;
                  setIsDecor(decorative);
                  if (!decorative && !alt.trim()) setAlt(r.alt || r.alt_if_informative || "");
                }}
              >
                {isDecor ? __("It gives information", "bears-accessibility") : __("It is only decoration", "bears-accessibility")}
              </Button>
            </div>
          )}
          {mismatch && (
            <Notice spokenMessage="" status="warning" isDismissible={false} className="bears-lang-notice">
              <p>
                {sprintf(
                  /* translators: 1: site language, 2: detected content language */
                  __("The site language is %1$s, but the text around the image is in %2$s. The suggestion was written in %1$s.", "bears-accessibility"),
                  mismatch.page,
                  mismatch.content,
                )}
              </p>
              <AiButton inline onClick={() => generate(true, mismatch.content)} busy={ai.status === "loading"}>
                {sprintf(
                  /* translators: %s: language code, e.g. hu */
                  __("Generate in the content language (%s)", "bears-accessibility"),
                  mismatch.content,
                )}
              </AiButton>
              <p className="description">
                {__("Screen readers also read the whole page with the site language. Fix it under Settings → General → Site Language (or the post language of your multilingual plugin).", "bears-accessibility")}
              </p>
            </Notice>
          )}
          {(r.needs_review && !mismatch && !langInfo?.overridden || r.warnings?.length > 0 || langInfo?.warning === "unknown") && (
            <Notice spokenMessage="" status="warning" isDismissible={false}>
              {__("Please review this suggestion before applying it.", "bears-accessibility")}
              {(r.warnings || []).map((w) => (
                <span key={w}> {WARNING_LABELS[w]}</span>
              ))}
              {langInfo?.warning === "unknown" &&
                ` ${__("The content language could not be determined reliably.", "bears-accessibility")}`}
            </Notice>
          )}
        </div>
      )}

      {!isDecor && r?.role === "text" && (
        <>
          <Notice spokenMessage="" status="info" isDismissible={false}>
            {__(
              "Text in an image cannot be resized, translated or found by search, and screen readers cannot step through it. Real text on the page is best (WCAG 1.4.5).",
              "bears-accessibility",
            )}
          </Notice>
          <p className="bears-way-current" tabIndex={-1}>
            {textWays.find((w) => w.value === textMode)?.label}
          </p>
          {(textMode === "page" || textMode === "replace") && r.text_structure && (
            <TextPreview structure={r.text_structure} />
          )}
        </>
      )}

      {!isDecor && r?.role === "complex" && r.text_structure && (
        <>
          <TextPreview structure={r.text_structure} />
          <CheckboxControl
            label={__("Insert the data as a table below the image (in a details box)", "bears-accessibility")}
            checked={insertLongDesc}
            onChange={setInsertLongDesc}
          />
        </>
      )}

      {!isDecor && ((r?.role === "complex" && !r.text_structure) || (r?.role === "text" && textMode === "below")) && (
        <>
          <TextareaControl
            label={
              r.role === "text"
                ? __("Full text of the image", "bears-accessibility")
                : __("Long description (text alternative for complex image)", "bears-accessibility")
            }
            value={longDesc}
            onChange={setLongDesc}
          />
          <CheckboxControl
            label={__("Insert the long description below the image", "bears-accessibility")}
            checked={insertLongDesc}
            onChange={setInsertLongDesc}
          />
        </>
      )}

      {!isDecor && (r?.role === "text" || r?.role === "complex") && /\d/.test(
        [r.long_description, r.alt, structureText(r.text_structure)].join(" "),
      ) && (
        <NumberCheck
          imageUrl={imageRefOf(block).url}
          text={structureLines(r.text_structure).join("\n") || r.long_description || r.alt || ""}
          showLines={
            !(
              r.text_structure &&
              ((r.role === "text" && (textMode === "page" || textMode === "replace")) || r.role === "complex")
            )
          }
        />
      )}

      {!isDecor && r?.role === "text" && <WayButtons ways={textWays} current={textMode} onChange={setTextMode} />}

      <ApplyButton
        label={
          textOnPage
            ? textMode === "replace"
              ? __("Replace the image with the text", "bears-accessibility")
              : __("Put the text on the page", "bears-accessibility")
            : isDecor
              ? __("Mark as decorative", "bears-accessibility")
              : undefined
        }
        onClick={apply}
        disabled={(!alt.trim() && !isDecor) || fileName}
        hint={
          fileName
            ? fileNameHint
            : linked
            ? __("Write a text alternative or let the AI write one.", "bears-accessibility")
            : __("Write a text alternative, let the AI write one, or mark the image as decorative.", "bears-accessibility")
        }
      />
    </div>
  );
};

const altOf = (block) => {
  if (block.name === "core/media-text" && block.attributes?.mediaType !== "image") return null;
  if (!IMAGE_BLOCKS.includes(block.name) || !imageRefOf(block).url) return null;
  return block.attributes?.[altKeyOf(block)] || "";
};

/** Missing alt (error). */
const ImgAlt = (block, iframeBody, ctx) => {
  const alt = altOf(block);
  if (alt === null || alt.trim() !== "" || isMarkedDecorative(block)) return null;

  const linked = !!block.attributes?.href;
  // A Cover picture is often only decoration behind the text: a person has to
  // decide. A linked picture without a name is a certain failure.
  const background = block.name === "core/cover" && !linked;
  return {
    severity: background ? SEVERITY.WARNING : SEVERITY.ERROR,
    thumbnail: imageRefOf(block).url,
    title: linked ? __("This linked image has no text alternative", "bears-accessibility") : undefined,
    what: linked
      ? __("This linked image has no alternative text, so the link has no accessible name.", "bears-accessibility")
      : __("Images should include an alt attribute describing the image content.", "bears-accessibility"),
    why: linked
      ? __("For an image that is the only content of a link, the alternative text must say where the link goes or what it does.", "bears-accessibility")
      : __("Screen readers cannot determine what is displayed in an image without alternative text, which describes the content and meaning of the image.", "bears-accessibility"),
    impact: background ? __("If the background picture carries information, describe it. If it is only decoration, mark it as decorative.", "bears-accessibility") : linked ? __("Screen reader users won't know where the link goes.", "bears-accessibility") : undefined,
    fixComponent: <AltFixComponent block={block} iframeBody={iframeBody} ctx={ctx} />,
    block,
  };
};



/**
 * Suspicious alt (warning): file name, generic word, or identical to caption.
 * Equalize Digital equivalents: img_alt_invalid, img_alt_redundant.
 */
export const ImgAltQuality = (block, iframeBody, ctx) => {
  const alt = (altOf(block) || "").trim();
  if (!alt) return null;

  // Contradiction: marked decorative (hidden from screen readers) yet described.
  if (isMarkedDecorative(block)) {
    return {
      severity: SEVERITY.WARNING,
      thumbnail: imageRefOf(block).url,
      title: __("This image is marked decorative but has a text alternative", "bears-accessibility"),
      impact: __("Screen readers skip decorative images, so the description is never read.", "bears-accessibility"),
      what: __("Decide whether the image is decorative or informative.", "bears-accessibility"),
      why: __("A decorative image gets an empty alternative text. If the image carries information, untick “Decorative image” and keep the description.", "bears-accessibility"),
      fixComponent: <AltFixComponent block={block} iframeBody={iframeBody} ctx={ctx} />,
      block,
    };
  }

  const lower = alt.toLowerCase();
  const caption = toPlainText(block.attributes?.caption).toLowerCase();
  let what = null;
  if (isFileNameText(alt))
    what = __("The alternative text looks like a file name.", "bears-accessibility");
  else if (isGenericAlt(alt))
    what = __("The alternative text is a generic word that does not describe the image.", "bears-accessibility");
  else if (caption && lower === caption)
    what = __("The alternative text repeats the caption.", "bears-accessibility");
  if (!what) return null;

  return {
    severity: SEVERITY.WARNING,
    thumbnail: imageRefOf(block).url,
    what,
    why: __("Screen reader users hear the alternative text instead of seeing the image; it must convey the image's purpose without repeating nearby text.", "bears-accessibility"),
    fixComponent: <AltFixComponent block={block} iframeBody={iframeBody} ctx={ctx} />,
    block,
  };
};

/* ---------------- Image of text, without AI (1.4.5) ---------------- */

/** Words in a file name, caption or alt text that point to an image full of text. */
const TEXT_IMAGE_WORDS = new Set(
  [
    // en
    "poster flyer leaflet brochure menu timetable schedule programme program infographic screenshot invitation agenda notice handout",
    // hu
    "plakát plakat szórólap szorolap prospektus menü menu étlap etlap órarend orarend program műsor infografika képernyőkép kepernyokep meghívó meghivo napirend hirdetmény hirdetmeny",
    // de
    "plakat flyer flugblatt broschüre broschuere speisekarte stundenplan fahrplan programm infografik bildschirmfoto screenshot einladung tagesordnung aushang",
  ]
    .join(" ")
    .split(" "),
);

const textImageHint = (block) => {
  const { url } = imageRefOf(block);
  const file = decodeURIComponent((url || "").split("/").pop() || "").replace(/\.[a-z0-9]+(\?.*)?$/i, "");
  const text = [file, block.attributes?.[altKeyOf(block)] || "", toPlainText(block.attributes?.caption)].join(" ").toLowerCase();
  return text.split(/[^\p{L}\p{N}]+/u).find((w) => TEXT_IMAGE_WORDS.has(w)) || null;
};

const TextImageFix = ({ block, iframeBody }) => {
  const [answer, setAnswer] = useState("");
  const [text, setText] = useState("");
  const { insertAfter } = useBlockActions();
  const insert = () => {
    const lines = text.split(/\n+/).map((l) => l.trim()).filter(Boolean);
    const blocks =
      lines.length > 2
        ? [createBlock("core/list", {}, lines.map((l) => createBlock("core/list-item", { content: escapeHTML(l) })))]
        : lines.map((l) => createBlock("core/paragraph", { content: escapeHTML(l) }));
    if (!insertAfter(block, blocks)) return false;
    markReviewed(block, "ImgTextSuspect");
    HighlightBlock(block, iframeBody, false);
  };
  const answers = [
    { value: "yes", label: __("Yes, it has text", "bears-accessibility") },
    { value: "no", label: __("No, it is a photo or a drawing", "bears-accessibility") },
  ];
  return (
    <div>
      <p className="bears-way-current" tabIndex={-1}>
        {__("Is there readable text on this image (dates, times, prices, a programme)?", "bears-accessibility")}
      </p>
      {!answer &&
        answers.map(({ value, label }) => (
          <Button key={value} variant="secondary" className="bears-option" __next40pxDefaultSize onClick={() => setAnswer(value)}>
            {label}
          </Button>
        ))}
      {answer === "yes" && (
        <>
          <TextareaControl
            label={__("Type the text that is on the image:", "bears-accessibility")}
            help={__("For example: “Saturday, 17 April, 10:00 Garden tour”. It goes below the image as real text; with three or more lines it becomes a list.", "bears-accessibility")}
            rows={6}
            value={text}
            onChange={setText}
          />
          <ApplyButton
            label={__("Put the text below the image", "bears-accessibility")}
            onClick={insert}
            disabled={!text.trim()}
            hint={__("Type the text first.", "bears-accessibility")}
          />
        </>
      )}
      {/* Before the answer the bar still shows its main button, as on every card. */}
      {!answer && (
        <ApplyButton
          label={__("Put the text below the image", "bears-accessibility")}
          disabled
          hint={__("Answer the question above first.", "bears-accessibility")}
          onClick={() => {}}
        />
      )}
      {answer && <WayButtons ways={answers} current={answer} onChange={setAnswer} />}
      {answer === "no" && <ReviewedButton block={block} iframeBody={iframeBody} ruleId="ImgTextSuspect" />}
    </div>
  );
};

/**
 * Without AI BEARS cannot see text in an image. A name like "poster" or
 * "timetable" is enough to ask. With AI, the alt-text task finds it instead.
 */
export const ImgTextSuspect = (block, iframeBody) => {
  if (isAiAvailable()) return null;
  if (!IMAGE_BLOCKS.includes(block.name) || !imageRefOf(block).url) return null;
  if (isMarkedDecorative(block) || isReviewed(block, "ImgTextSuspect")) return null;
  const word = textImageHint(block);
  if (!word) return null;
  return {
    severity: SEVERITY.SUGGESTION,
    thumbnail: imageRefOf(block).url,
    what: __("This image may contain text.", "bears-accessibility"),
    why: __(
      "Text inside an image cannot be read by screen readers, cannot be enlarged without blurring and is not found by search. Information such as dates and times should also be on the page as real text.",
      "bears-accessibility",
    ),
    facts: [[__("Hint", "bears-accessibility"), sprintf(/* translators: %s: a word like "poster" */ __("the name contains “%s”", "bears-accessibility"), word)]],
    fixComponent: <TextImageFix block={block} iframeBody={iframeBody} />,
    block,
  };
};

export default ImgAlt;

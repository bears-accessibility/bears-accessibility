/**
 * 1.4 – Audio without a transcript (WCAG 1.2.1, A).
 *
 * Deaf visitors need the spoken content of a recording as text. Reported for
 * Audio blocks and audio embeds (Spotify, SoundCloud…) when neither the
 * caption nor the next blocks hold a transcript. A "Transcript" section that
 * is still empty is reported too.
 *
 * Fix, in order of preference:
 *  1. write the transcript in the card (or let the AI draft it from a Media
 *     Library recording, with a model that can listen to audio); it goes
 *     into a "Transcript" section below the audio;
 *  2. a transcript file from the Media Library (File block below the audio);
 *  3. a link to a page that holds the transcript (site search included).
 */
import { useState } from "@wordpress/element";
import { __, sprintf } from "@wordpress/i18n";
import { Button, Notice, SelectControl, TextareaControl } from "@wordpress/components";
import { useSelect } from "@wordpress/data";
import { createBlock } from "@wordpress/blocks";
import { escapeHTML } from "@wordpress/escape-html";
import { MediaUpload, MediaUploadCheck, URLInput } from "@wordpress/block-editor";
import HighlightBlock from "../HighlightBlock";
import ApplyButton from "../ApplyButton";
import OptionButton from "../OptionButton";
import More from "../More";
import ReviewedButton from "../ReviewedButton";
import AiButton from "../ai/AiButton";
import AiStatus from "../ai/AiStatus";
import { useAiTask } from "../ai/useAiTask";
import { contentLanguage } from "../core/language";
import { isReviewed } from "../core/reviewed";
import { isAiAvailable, SEVERITY, settings } from "../core/settings";
import { toPlainText } from "../core/text";
import { listLang } from "../core/wordlists";
import { isAudioBlock, playlistTracks, transcriptNear } from "../core/checks14";
import { useBlockActions } from "../core/blockActions";

const LABEL = { en: "Transcript", hu: "Átirat", de: "Transkript" };

/** Longest recording the AI transcribes (seconds); the server checks it too. */
const MAX_AI_SECONDS = 900;

const FILE_TYPES = [
  "text/plain",
  "application/pdf",
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/vnd.oasis.opendocument.text",
];

const SPEAKER = /^([^:\n]{1,40}?):\s+(.+)$/u;

/**
 * Lines of the text box → paragraphs. When several lines start with
 * "Name: …" (a conversation), the names are made bold: "<strong>Anna:</strong> …".
 */
const toParagraphs = (text) => {
  const lines = text
    .split(/\n+/)
    .map((line) => line.trim())
    .filter(Boolean);
  const dialogue = lines.filter((line) => SPEAKER.test(line)).length >= 2;
  return lines.map((line) => {
    const m = dialogue ? line.match(SPEAKER) : null;
    const content = m ? `<strong>${escapeHTML(m[1])}:</strong> ${escapeHTML(m[2])}` : escapeHTML(line);
    return createBlock("core/paragraph", { content });
  });
};

const AiPart = ({ block, ctx, lang, onText }) => {
  const ai = useAiTask("transcript");
  const tracks = playlistTracks(block);
  const [chosen, setChosen] = useState(0);
  const track = tracks[chosen]?.attributes;
  const id = track ? track.id : block.name === "core/audio" ? block.attributes?.id : 0;
  const media = useSelect((select) => (id ? select("core").getMedia(id, { context: "view" }) : null), [id]);
  const seconds = media?.media_details?.length || 0;

  const run = async (force = false) => {
    const result = await ai.run(
      {
        lang,
        attachment: id,
        src: track?.src || block.attributes?.src || "",
        caption: toPlainText(track?.title || block.attributes?.caption),
        heading: ctx.doc.nearestHeading(block),
      },
      { force },
    );
    if (!result?.paragraphs?.length) return;
    // One recording of a playlist: its title first, added below the earlier ones.
    onText(result.paragraphs.join("\n\n"), track ? toPlainText(track.title) : null);
  };

  // Why no AI transcript can be made here, and what to do: an info box, not a
  // line that is easy to miss.
  let reason = null;
  if (!id) {
    reason = {
      short: __("No AI transcript: the audio is not in the Media Library.", "bears-accessibility"),
      long: __("Upload the file to the Media Library and swap it in the Audio block (Replace button). Or write the transcript yourself.", "bears-accessibility"),
    };
  } else if (settings.ai.audio === false || ai.code === "bears_ai_no_audio_model") {
    reason = {
      short: __("No AI transcript: no connected model can listen to audio.", "bears-accessibility"),
      long: (
        <>
          {__("An AI transcript needs a model that can listen to audio (e.g. Gemini). Or write the transcript yourself.", "bears-accessibility")}{" "}
          {settings.ai.canManage && settings.ai.settingsUrl && (
            <a href={settings.ai.settingsUrl} target="_blank" rel="noreferrer">
              {__("Settings", "bears-accessibility")}
            </a>
          )}
        </>
      ),
    };
  } else if (seconds > MAX_AI_SECONDS || ai.code === "bears_audio_too_long") {
    reason = {
      short: __("No AI transcript: the recording is longer than about 15 minutes.", "bears-accessibility"),
      long: __("Write the transcript yourself, or split the recording.", "bears-accessibility"),
    };
  }

  const picker = tracks.length > 1 && (
    <SelectControl
      label={__("Which recording should the AI write down?", "bears-accessibility")}
      value={String(chosen)}
      onChange={(value) => setChosen(Number(value))}
      options={tracks.map((t, i) => ({ value: String(i), label: toPlainText(t.attributes?.title) || `${i + 1}.` }))}
      __nextHasNoMarginBottom
    />
  );

  if (reason) {
    return (
      <div className="bears-ai-unavailable">
        {picker}
        <p className="bears-muted">{reason.short}</p>
        <More summary={__("What can I do?", "bears-accessibility")}>
          <p>{reason.long}</p>
        </More>
      </div>
    );
  }

  return (
    <>
      {picker}
      <AiButton describe={__("AI listens to the recording and writes what is said.", "bears-accessibility")} ready={__("Listen and correct the transcript before adding it.", "bears-accessibility")} onClick={() => run(!!ai.result)} busy={ai.status === "loading"} done={!!ai.result} again={__("New transcript with AI", "bears-accessibility")}>
        {__("Make a transcript with AI", "bears-accessibility")}
      </AiButton>
      <AiStatus
        {...ai}
        onRetry={() => run(true)}
        loadingText={__("Making the transcript… Listening can take a minute or two, you can keep working meanwhile.", "bears-accessibility")}
      />
      {ai.result?.paragraphs?.length > 0 && (
        <Notice spokenMessage="" status="warning" isDismissible={false}>
          {__("This is a machine transcript. Listen to the recording and correct it before adding it, especially names and numbers.", "bears-accessibility")}
        </Notice>
      )}
    </>
  );
};

/** Is this a usable link target: an http(s) address or a path on this site? */
const linkTarget = (value) => {
  const v = value.trim();
  if (!v) return null;
  try {
    const url = new URL(v, window.location.origin);
    if (!/^https?:$/.test(url.protocol)) return null;
    if (!/^(https?:\/\/|\/)/i.test(v)) return null; // "transcript" alone is not an address
    return url;
  } catch {
    return null;
  }
};

const FixComponent = ({ block, iframeBody, lang, ctx, section }) => {
  const [mode, setMode] = useState("write");
  const [text, setText] = useState("");
  const [file, setFile] = useState(null);
  const [url, setUrl] = useState("");
  const [pageTitle, setPageTitle] = useState("");
  const { insertAfter, replaceInnerBlocks } = useBlockActions();
  const label = LABEL[listLang(lang)];
  const target = linkTarget(url);
  const external = !!target && target.origin !== window.location.origin;

  // Below the audio, without moving the cursor or scrolling the page.
  const addText = (transcript, title) =>
    setText((before) => (title === null ? transcript : [before.trim(), title, transcript].filter(Boolean).join("\n\n")));
  const addBelow = (newBlock) => {
    const added = insertAfter(block, newBlock);
    HighlightBlock(block, iframeBody, false);
    return added;
  };

  const apply = () => {
    if (mode === "write") {
      if (section) {
        replaceInnerBlocks(section.clientId, toParagraphs(text), false);
        HighlightBlock(block, iframeBody, false);
      } else {
        return addBelow(createBlock("core/details", { summary: label }, toParagraphs(text)));
      }
    } else if (mode === "file") {
      return addBelow(
        createBlock("core/file", {
          id: file.id,
          href: file.url,
          fileName: escapeHTML(`${label}: ${file.name}`),
          showDownloadButton: true,
        }),
      );
    } else {
      const name = pageTitle ? `${label}: ${toPlainText(pageTitle)}` : label;
      return addBelow(createBlock("core/paragraph", { content: `<a href="${escapeHTML(target.href)}">${escapeHTML(name)}</a>` }));
    }
  };

  const ready = mode === "write" ? !!text.trim() : mode === "file" ? !!file : !!target;
  const applyLabel =
    mode === "write"
      ? section
        ? __("Add to the Transcript section", "bears-accessibility")
        : __("Add the transcript", "bears-accessibility")
      : mode === "file"
        ? __("Add the file", "bears-accessibility")
        : __("Add the link", "bears-accessibility");
  const hint =
    mode === "write"
      ? __("Write the transcript first.", "bears-accessibility")
      : mode === "file"
        ? __("Choose the file first.", "bears-accessibility")
        : __("Give the address of the page first.", "bears-accessibility");

  return (
    <div className="bears-transcript-fix">
      {section && (
        <p>{__("There is a Transcript section below the audio, but it is still empty. Write what is said in the recording:", "bears-accessibility")}</p>
      )}

      {mode === "write" && (
        <>
          {isAiAvailable() && <AiPart block={block} ctx={ctx} lang={lang} onText={addText} />}
          <TextareaControl
            label={__("Type or paste what is said in the recording:", "bears-accessibility")}
            help={__("For example: “Anna: Welcome to the garden.” Each line becomes a paragraph.", "bears-accessibility")}
            rows={8}
            value={text}
            onChange={setText}
          />
        </>
      )}

      {mode === "file" && (
        <>
          <p className="bears-muted">
            {__("Text on the page is best. A file works too if it is accessible itself (e.g. a Word document or a well-made PDF).", "bears-accessibility")}
          </p>
          <MediaUploadCheck>
            <MediaUpload
              allowedTypes={FILE_TYPES}
              onSelect={(media) => setFile({ id: media.id, url: media.url, name: media.title || media.filename || media.url })}
              render={({ open }) => (
                <p>
                  <Button variant="secondary" onClick={open}>
                    {file ? __("Choose another file", "bears-accessibility") : __("Choose or upload the transcript file", "bears-accessibility")}
                  </Button>
                </p>
              )}
            />
          </MediaUploadCheck>
          {file && (
            <p className="bears-muted">
              {sprintf(/* translators: %s: file name */ __("Chosen: %s", "bears-accessibility"), file.name)}
            </p>
          )}
        </>
      )}

      {mode === "link" && (
        <>
          <URLInput
            className="bears-url-input"
            label={__("Enter the address of the page with the transcript:", "bears-accessibility")}
            value={url}
            onChange={(value, post) => {
              setUrl(value);
              setPageTitle(post?.title || "");
            }}
            __nextHasNoMarginBottom
          />
          <p className="bears-muted">
            {__("Type the title of a page on this site to search for it, or paste the address of another site (e.g. the podcast's page).", "bears-accessibility")}
          </p>
          {external && (
            <p className="bears-ai-reason">
              {__("This points to another site: check that the full transcript is there.", "bears-accessibility")}
            </p>
          )}
        </>
      )}

      <ApplyButton label={applyLabel} onClick={apply} disabled={!ready} hint={hint} />
      {/* The other ways to add it: quiet rows under the primary button. */}
      {!section && mode !== "write" && (
        <OptionButton onClick={() => setMode("write")}>{__("Write the transcript here instead", "bears-accessibility")}</OptionButton>
      )}
      {!section && mode !== "file" && (
        <OptionButton onClick={() => setMode("file")}>{__("The transcript is in a file", "bears-accessibility")}</OptionButton>
      )}
      {!section && mode !== "link" && (
        <OptionButton onClick={() => setMode("link")}>{__("The transcript is on another page", "bears-accessibility")}</OptionButton>
      )}
      <ReviewedButton block={block} iframeBody={iframeBody} ruleId="AudioTranscript" />
    </div>
  );
};

const AudioTranscript = (block, iframeBody, ctx) => {
  if (!isAudioBlock(block) || isReviewed(block, "AudioTranscript")) return null;
  const lang = contentLanguage(ctx.doc.docText(1000));
  // For a playlist the transcript comes after its last track.
  const tracks = playlistTracks(block);
  const found = transcriptNear(
    ctx.doc.allBlocks,
    ctx.doc.allBlocks.indexOf(tracks.length ? tracks[tracks.length - 1] : block),
    ctx.doc.textOf,
    lang,
    toPlainText(block.attributes?.caption),
  );
  if (found.state === "ok") return null;
  return {
    severity: SEVERITY.WARNING,
    title: found.section ? __("The transcript section is empty", "bears-accessibility") : undefined,
    what: "",
    why: __(
      "Deaf and hard of hearing visitors can't follow a recording. A transcript also helps those who can't play sound and makes the content searchable.",
      "bears-accessibility",
    ),
    fixComponent: <FixComponent block={block} iframeBody={iframeBody} lang={lang} ctx={ctx} section={found.section || null} />,
    block,
    // A new card once the section exists: its form must start fresh.
    key: `AudioTranscript:${block.clientId}:${found.state}`,
  };
};

export default AudioTranscript;

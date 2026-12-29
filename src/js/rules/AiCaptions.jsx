/**
 * Captions drafted by the AI from the video's sound. The editor corrects them,
 * then they are saved as a .vtt file in the Media Library.
 */
import { useState } from "@wordpress/element";
import { __, sprintf } from "@wordpress/i18n";
import { Notice, TextareaControl } from "@wordpress/components";
import { select } from "@wordpress/data";
import ApplyButton from "../ApplyButton";
import AiButton from "../ai/AiButton";
import AiStatus from "../ai/AiStatus";
import { describeError, runAiTask } from "../ai/client";
import { soundPieces, toVtt } from "../core/captions";

const problems = {
  too_big: () => __("The video file is too large (at most 250 MB).", "bears-accessibility"),
  too_long: () => __("The video is longer than about 15 minutes.", "bears-accessibility"),
  unreadable: () => __("The sound of this video could not be read in the browser.", "bears-accessibility"),
};

/** hideSave: a captions file is chosen by hand, so its button is the main one. */
const AiCaptions = ({ url, lang, onSave, onDraft, hideSave = false }) => {
  const [state, setState] = useState({ status: "idle", error: null, step: "" });
  const [vtt, setVtt] = useState("");
  const [saving, setSaving] = useState(false);

  const run = async (force = false) => {
    setState({ status: "loading", error: null, step: __("Reading the sound of the video…", "bears-accessibility") });
    try {
      const pieces = await soundPieces(url);
      const cues = [];
      for (let i = 0; i < pieces.length; i++) {
        const { audio, offset, seconds } = pieces[i];
        setState({
          status: "loading",
          error: null,
          step: sprintf(/* translators: 1: part number, 2: number of parts */ __("Listening: part %1$d of %2$d…", "bears-accessibility"), i + 1, pieces.length),
        });
        const result = await runAiTask("captions", { audio, seconds, lang }, { force });
        result.cues.forEach((c) => cues.push({ ...c, start: c.start + offset, end: c.end + offset }));
      }
      if (!cues.length) {
        setState({ status: "error", error: __("No speech was heard in this video.", "bears-accessibility"), step: "" });
        return;
      }
      setVtt(toVtt(cues));
      onDraft?.();
      setState({ status: "done", error: null, step: "" });
    } catch (error) {
      setState({ status: "error", error: problems[error?.code]?.() || describeError(error), step: "" });
    }
  };

  const save = () => {
    const upload = select("core/block-editor").getSettings().mediaUpload;
    const name = `${(url.split("/").pop() || "video").replace(/\.[a-z0-9]+(\?.*)?$/i, "")}-captions.vtt`;
    const fail = () => {
      setSaving(false);
      setState({ status: "error", error: __("The captions file could not be saved to the Media Library.", "bears-accessibility"), step: "" });
    };
    if (!upload) return fail();
    setSaving(true);
    upload({
      filesList: [new window.File([vtt], name, { type: "text/vtt" })],
      allowedTypes: ["text"],
      onFileChange: ([media]) => {
        if (!media?.id) return; // the first call is a local preview
        setSaving(false);
        onSave(media.url);
      },
      onError: fail,
    });
  };

  return (
    <>
      <AiButton
        describe={__("AI listens to the video and writes timed captions.", "bears-accessibility")}
        ready={__("Check the captions while watching the video.", "bears-accessibility")}
        onClick={() => run(!!vtt)}
        busy={state.status === "loading"}
        done={!!vtt}
        again={__("New captions with AI", "bears-accessibility")}
      >
        {__("Make captions with AI", "bears-accessibility")}
      </AiButton>
      <AiStatus status={state.status} error={state.error} onRetry={() => run(true)} loadingText={state.step} />
      {vtt && (
        <>
          <Notice spokenMessage="" status="warning" isDismissible={false}>
            {__("Machine captions. Check the words, names, numbers and the timing before adding them.", "bears-accessibility")}
          </Notice>
          <TextareaControl label={__("Captions (WebVTT):", "bears-accessibility")} rows={10} value={vtt} onChange={setVtt} />
          {!hideSave && (
            <ApplyButton
              label={__("Add captions", "bears-accessibility")}
              onClick={save}
              disabled={saving || !vtt.trim().startsWith("WEBVTT")}
              hint={__("The text must start with WEBVTT.", "bears-accessibility")}
            />
          )}
        </>
      )}
    </>
  );
};

export default AiCaptions;

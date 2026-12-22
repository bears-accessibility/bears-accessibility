/**
 * Audio, video and animated images (added in 1.3).
 *
 *  MediaAutoplay  – WCAG 1.4.2: audio / video that starts with sound by itself
 *  MovingMedia    – WCAG 2.2.2: animated GIF; silent autoplay video without controls
 *  VideoCaptions  – WCAG 1.2.2: video block without a captions / subtitles track
 */
import { useState } from "@wordpress/element";
import { __, sprintf } from "@wordpress/i18n";
import { Button, Notice } from "@wordpress/components";
import { select, useDispatch } from "@wordpress/data";
import { MediaUpload, MediaUploadCheck } from "@wordpress/block-editor";
import HighlightBlock from "../HighlightBlock";
import ApplyButton from "../ApplyButton";
import More from "../More";
import ReviewedButton from "../ReviewedButton";
import { SEVERITY } from "../core/settings";
import { hasCaptionTrack, playbackProblem } from "../core/contentChecks";
import { animatedGif } from "../core/gifCheck";
import { isReviewed } from "../core/reviewed";
import { contentLanguage, languageName } from "../core/language";

/* ---------------- MediaAutoplay (1.4.2) ---------------- */

const AutoplayFix = ({ block, iframeBody }) => {
  const { updateBlockAttributes } = useDispatch("core/block-editor");
  return (
    <div>
      <p>
        {block.name === "core/audio"
          ? __(
              "It starts by itself on the published page (not here in the editor). The player stays, so visitors can still start it.",
              "bears-accessibility",
            )
          : __(
              "It starts by itself, with sound, on the published page (not here in the editor). The player stays, so visitors can still start it.",
              "bears-accessibility",
            )}
      </p>
      <ApplyButton
        label={__("Turn off autoplay", "bears-accessibility")}
        onClick={() => {
          updateBlockAttributes(block.clientId, { autoplay: false, controls: true });
          HighlightBlock(block, iframeBody, false);
        }}
      />
    </div>
  );
};

export const MediaAutoplay = (block, iframeBody) => {
  if (playbackProblem(block.name, block.attributes) !== "sound") return null;
  return {
    severity: SEVERITY.ERROR,
    what: __("This media starts playing with sound by itself.", "bears-accessibility"),
    why: __(
      "Sound that starts by itself talks over the screen reader, so its users cannot hear the page or find the button to stop it.",
      "bears-accessibility",
    ),
    fixComponent: <AutoplayFix block={block} iframeBody={iframeBody} />,
    block,
  };
};
MediaAutoplay.usesContext = true;

/* ---------------- MovingMedia (2.2.2) ---------------- */

const MotionVideoFix = ({ block, iframeBody }) => {
  const { updateBlockAttributes } = useDispatch("core/block-editor");
  return (
    <div>
      <p>
        {__(
          "Visitors cannot pause it on the published page: its player controls are off.",
          "bears-accessibility",
        )}
      </p>
      <ApplyButton
        label={__("Show the player controls", "bears-accessibility")}
        onClick={() => {
          updateBlockAttributes(block.clientId, { controls: true });
          HighlightBlock(block, iframeBody, false);
        }}
      />
    </div>
  );
};

/**
 * Human wording for a GIF's running time. A very high loop count (e.g. 65535)
 * is, for a visitor, the same as looping forever.
 */
const gifDurationText = (timing) => {
  if (timing.infinite || timing.duration > 600) return __("Loops continuously", "bears-accessibility");
  if (timing.duration >= 90) {
    return sprintf(
      /* translators: %d: minutes */
      __("About %d minutes", "bears-accessibility"),
      Math.round(timing.duration / 60),
    );
  }
  return sprintf(
    /* translators: %d: seconds */
    __("About %d seconds", "bears-accessibility"),
    Math.round(timing.duration),
  );
};

/** The first frame of a GIF as a PNG file (null if the browser cannot read the image). */
const firstFrame = (url) =>
  new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      try {
        const canvas = document.createElement("canvas");
        canvas.width = img.naturalWidth;
        canvas.height = img.naturalHeight;
        canvas.getContext("2d").drawImage(img, 0, 0);
        const base = (url.split("/").pop() || "image").replace(/\.gif.*$/i, "");
        canvas.toBlob((blob) => resolve(blob ? new File([blob], `${base}-still.png`, { type: "image/png" }) : null), "image/png");
      } catch (e) {
        resolve(null);
      }
    };
    img.onerror = () => resolve(null);
    img.src = url;
  });

const GifFix = ({ block, iframeBody, timing }) => {
  const { selectBlock, updateBlockAttributes } = useDispatch("core/block-editor");
  const known = timing && typeof timing === "object";
  const [state, setState] = useState("idle"); // idle | busy | failed

  const toStill = async () => {
    setState("busy");
    const file = await firstFrame(block.attributes.url);
    const upload = select("core/block-editor").getSettings().mediaUpload;
    if (!file || !upload) {
      setState("failed");
      return;
    }
    upload({
      filesList: [file],
      allowedTypes: ["image"],
      onFileChange: ([media]) => {
        if (!media?.id) return; // the first call is a local preview
        updateBlockAttributes(block.clientId, { url: media.url, id: media.id });
        HighlightBlock(block, iframeBody, false);
      },
      onError: () => setState("failed"),
    });
  };

  const manual = (
    <>
      <ol className="bears-steps">
        <li>{__("Click the button below to select the image.", "bears-accessibility")}</li>
        <li>{__("In the toolbar above the image, choose Replace and pick a new image or video.", "bears-accessibility")}</li>
      </ol>
      <Button variant="secondary" onClick={() => selectBlock(block.clientId)}>
        {__("Select the image", "bears-accessibility")}
      </Button>
    </>
  );

  return (
    <div>
      {known ? (
        <>
          <p>{__("BEARS puts its first frame in its place as a still image.", "bears-accessibility")}</p>
          {state === "failed" && (
            <Notice spokenMessage="" status="warning" isDismissible={false}>
              {__("BEARS could not make a still image of this file. Replace it by hand as described below.", "bears-accessibility")}
            </Notice>
          )}
          <ApplyButton
            label={__("Replace with a still image", "bears-accessibility")}
            onClick={toStill}
            disabled={state === "busy"}
          />
          <More summary={__("Use another image or a video instead", "bears-accessibility")} open={state === "failed"}>
            {manual}
          </More>
        </>
      ) : (
        <>
          <p>{__("Replace it with a still image, or with a video that has player controls:", "bears-accessibility")}</p>
          {manual}
          {/* Only when BEARS could not read the file: then the editor checks it. */}
          <ReviewedButton block={block} iframeBody={iframeBody} ruleId="MovingMedia" />
        </>
      )}
    </div>
  );
};

export const MovingMedia = (block, iframeBody) => {

  if (playbackProblem(block.name, block.attributes) === "motion") {
    return {
      severity: SEVERITY.WARNING,
      what: __("This video plays by itself and cannot be paused.", "bears-accessibility"),
      why: __(
        "Moving content that cannot be paused distracts people with attention or reading difficulties and can make some people feel unwell.",
        "bears-accessibility",
      ),
      fixComponent: <MotionVideoFix block={block} iframeBody={iframeBody} />,
      block,
    };
  }

  if (block.name === "core/image") {
    const timing = animatedGif(block.attributes?.url);
    const known = timing && typeof timing === "object";
    // WCAG 2.2.2 applies only to movement that lasts more than 5 seconds.
    if (known && timing.duration <= 5) return null;
    if (!known && timing !== "unknown") return null;
    // The editor's "I checked it" counts only where BEARS could not read the file.
    if (!known && isReviewed(block, "MovingMedia")) return null;
    return {
      severity: SEVERITY.WARNING,
      title: known
        ? __("This animated image cannot be paused", "bears-accessibility")
        : __("This GIF may be animated and cannot be paused", "bears-accessibility"),
      what: __("Animated GIF without a way to pause it.", "bears-accessibility"),
      why: __(
        "Moving content that cannot be paused distracts people with attention or reading difficulties and can make some people feel unwell.",
        "bears-accessibility",
      ),
      fixComponent: <GifFix block={block} iframeBody={iframeBody} timing={timing} />,
      block,
      facts: known
        ? [
            [__("Animation", "bears-accessibility"), gifDurationText(timing)],
            [__("Allowed without pause", "bears-accessibility"), __("5 seconds", "bears-accessibility")],
          ]
        : undefined,
    };
  }
  return null;
};
MovingMedia.usesContext = true;

/* ---------------- VideoCaptions (1.2.2) ---------------- */

const CaptionsFix = ({ block, iframeBody, ctx }) => {
  const { updateBlockAttributes } = useDispatch("core/block-editor");
  const [file, setFile] = useState({ url: "", name: "" });
  const lang = contentLanguage(ctx.doc.docText()) || "en";
  const label = languageName(lang) || lang;

  const apply = () => {
    const tracks = [
      ...(block.attributes.tracks || []),
      { src: file.url, kind: "captions", srclang: lang.split("-")[0], label, default: true },
    ];
    updateBlockAttributes(block.clientId, { tracks });
    HighlightBlock(block, iframeBody, false);
  };

  return (
    <div>
      <p>{__("Add a captions file (.vtt) with the spoken text and important sounds.", "bears-accessibility")}</p>
      <More summary={__("Where do I get one?", "bears-accessibility")}>
        <p>{__("YouTube Studio and most video editors can export one. You can upload it to the Media Library here.", "bears-accessibility")}</p>
      </More>
      <MediaUploadCheck>
        <MediaUpload
          allowedTypes={["text/vtt"]}
          onSelect={(media) => setFile({ url: media.url, name: media.filename || media.title || media.url })}
          render={({ open }) => (
            <p>
              <Button variant="secondary" onClick={open}>
                {file.url
                  ? __("Choose another captions file", "bears-accessibility")
                  : __("Choose or upload a captions file", "bears-accessibility")}
              </Button>
            </p>
          )}
        />
      </MediaUploadCheck>
      {file.name && (
        <p className="bears-muted">
          {sprintf(
            /* translators: 1: file name, 2: language name */
            __("%1$s will be added as %2$s captions.", "bears-accessibility"),
            file.name,
            label,
          )}
        </p>
      )}
      <ApplyButton
        label={__("Add captions", "bears-accessibility")}
        onClick={apply}
        disabled={!file.url.trim()}
        hint={__("Choose a captions file first.", "bears-accessibility")}
      />
      <ReviewedButton block={block} iframeBody={iframeBody} ruleId="VideoCaptions" />
    </div>
  );
};

export const VideoCaptions = (block, iframeBody, ctx) => {
  if (block.name !== "core/video" || !block.attributes?.src) return null;
  if (isReviewed(block, "VideoCaptions")) return null;
  if (hasCaptionTrack(block.attributes.tracks)) return null;
  // A muted background video has no sound to caption.
  if (block.attributes.muted) return null;
  return {
    severity: SEVERITY.WARNING,
    what: __("This video has no captions.", "bears-accessibility"),
    why: __(
      "Deaf and hard of hearing visitors need captions to follow what is said, and many people watch videos with the sound off.",
      "bears-accessibility",
    ),
    fixComponent: <CaptionsFix block={block} iframeBody={iframeBody} ctx={ctx} />,
    block,
  };
};
VideoCaptions.usesContext = true;

/**
 * Audio, video and animated images (added in 1.3).
 *
 *  MediaAutoplay  – WCAG 1.4.2: audio / video that starts with sound by itself
 *  MovingMedia    – WCAG 2.2.2: animated GIF; silent autoplay video without controls
 *  VideoCaptions  – WCAG 1.2.2: video block without a captions / subtitles track
 */
import { useState } from "@wordpress/element";
import { __, sprintf } from "@wordpress/i18n";
import { Button } from "@wordpress/components";
import { useDispatch } from "@wordpress/data";
import { MediaUpload, MediaUploadCheck } from "@wordpress/block-editor";
import HighlightBlock from "../HighlightBlock";
import ApplyButton from "../ApplyButton";
import ReviewedButton from "../ReviewedButton";
import { SEVERITY } from "../core/settings";
import { hasCaptionTrack, playbackProblem } from "../core/contentChecks";
import { animatedGif } from "../core/gifCheck";
import { isReviewed } from "../core/registerExtensions";
import { contentLanguage, languageName } from "../core/language";

/* ---------------- MediaAutoplay (1.4.2) ---------------- */

const AutoplayFix = ({ block, iframeBody }) => {
  const { updateBlockAttributes } = useDispatch("core/block-editor");
  return (
    <div>
      <p>
        {block.name === "core/audio"
          ? __(
              "This Audio block is set to play by itself. It stays silent here in the editor, but on the published page it starts playing by itself. Visitors should start the sound themselves: turn off autoplay. The player controls stay, so anyone can still play it.",
              "bears-accessibility",
            )
          : __(
              "This Video block is set to play by itself, with sound. It stays silent here in the editor, but on the published page it starts playing by itself. Visitors should start the sound themselves: turn off autoplay. The player controls stay, so anyone can still play it.",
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
          "This Video block starts playing by itself, but its playback controls are switched off, so visitors cannot pause it. It stays still here in the editor, but it moves on the published page. Switch the player controls back on.",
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

const GifFix = ({ block, iframeBody, timing }) => {
  const { selectBlock } = useDispatch("core/block-editor");
  const known = timing && typeof timing === "object";
  return (
    <div>
      <p>
        {__(
          "Replace it with a still image, or with a video that has player controls.",
          "bears-accessibility",
        )}
      </p>
      <p>
        <Button variant="secondary" onClick={() => selectBlock(block.clientId)}>
          {__("Select the image to replace it", "bears-accessibility")}
        </Button>
      </p>
      <p className="bears-muted">
        {__("Then use Replace in the block toolbar.", "bears-accessibility")}
      </p>
      {/* Only when BEARS could not read the file: then the editor checks it. */}
      {!known && (
        <ReviewedButton block={block} iframeBody={iframeBody} ruleId="MovingMedia" />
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
      <p>
        {__(
          "Add a captions file (.vtt) with the spoken text and important sounds. You can upload it to the Media Library here. YouTube Studio and most video editors can export one.",
          "bears-accessibility",
        )}
      </p>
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

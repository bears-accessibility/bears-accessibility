/**
 * Audio, video and animated images (added in 1.3).
 *
 *  MediaAutoplay  – WCAG 1.4.2: audio / video that starts with sound by itself
 *  MovingMedia    – WCAG 2.2.2: animated GIF; silent autoplay video without controls
 *  VideoCaptions  – WCAG 1.2.2: video block without a captions / subtitles track
 */
import { useEffect, useState } from "@wordpress/element";
import { chevronLeft, chevronRight } from "@wordpress/icons";
import { __, sprintf } from "@wordpress/i18n";
import { Button, Notice } from "@wordpress/components";
import { select } from "@wordpress/data";
import { cloneBlock, createBlock } from "@wordpress/blocks";
import { MediaUpload, MediaUploadCheck } from "@wordpress/block-editor";
import HighlightBlock from "../HighlightBlock";
import ApplyButton from "../ApplyButton";
import More from "../More";
import ReviewedButton from "../ReviewedButton";
import { isAiAvailable, SEVERITY, settings } from "../core/settings";
import AiCaptions from "./AiCaptions";
import { hasCaptionTrack, playbackProblem } from "../core/contentChecks";
import { animatedGif, gifFrames } from "../core/gifCheck";
import { isReviewed } from "../core/reviewed";
import { contentLanguage, languageName } from "../core/language";
import { useBlockActions } from "../core/blockActions";

/* ---------------- MediaAutoplay (1.4.2) ---------------- */

const AutoplayFix = ({ block, iframeBody }) => {
  const { updateBlockAttributes } = useBlockActions();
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

/* ---------------- MovingMedia (2.2.2) ---------------- */

const MotionVideoFix = ({ block, iframeBody }) => {
  const { updateBlockAttributes } = useBlockActions();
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

const canvasFile = (canvas, url) =>
  new Promise((resolve) => {
    const base = (url.split("/").pop() || "image").replace(/\.gif.*$/i, "");
    canvas.toBlob((blob) => resolve(blob ? new File([blob], `${base}-still.png`, { type: "image/png" }) : null), "image/png");
  });

/** The first frame as the browser draws it, where frames cannot be decoded. */
const firstFrame = (url) =>
  new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      const canvas = document.createElement("canvas");
      canvas.width = img.naturalWidth;
      canvas.height = img.naturalHeight;
      canvas.getContext("2d").drawImage(img, 0, 0);
      resolve(canvas);
    };
    img.onerror = () => resolve(null);
    img.src = url;
  });

/** The frame that will replace the GIF, shown still; other frames by the arrows. */
const useStill = (url) => {
  const [frames, setFrames] = useState(null);
  const [index, setIndex] = useState(0);
  const [canvas, setCanvas] = useState(null);
  useEffect(() => {
    let live = true;
    gifFrames(url)
      .then((found) => {
        if (!live || !found) return;
        setFrames(found);
        setIndex(found.start);
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [url]);
  useEffect(() => {
    let live = true;
    const drawn = frames ? frames.draw(index) : firstFrame(url);
    drawn.then((c) => live && setCanvas(c)).catch(() => {});
    return () => {
      live = false;
    };
  }, [frames, index, url]);
  let preview = "";
  try {
    preview = canvas ? canvas.toDataURL("image/png") : "";
  } catch (e) {
    preview = ""; // an image of another site cannot be read
  }
  return { canvas, preview, index, setIndex, count: frames?.count || 1 };
};

const GifFix = ({ block, iframeBody, timing }) => {
  const { updateBlockAttributes } = useBlockActions();
  const known = timing && typeof timing === "object";
  const [state, setState] = useState("idle"); // idle | busy | failed
  const still = useStill(block.attributes.url);

  const replace = (media) => {
    updateBlockAttributes(block.clientId, { url: media.url, id: media.id });
    HighlightBlock(block, iframeBody, false);
  };

  const toStill = async () => {
    setState("busy");
    const file = still.preview ? await canvasFile(still.canvas, block.attributes.url) : null;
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
        replace(media);
      },
      onError: () => setState("failed"),
    });
  };

  // The Media Library opens at once: no steps to follow in the toolbar.
  const chooser = (
    <MediaUploadCheck>
      <MediaUpload
        allowedTypes={["image"]}
        onSelect={replace}
        render={({ open }) => (
          <Button variant="secondary" className="bears-option" onClick={open} __next40pxDefaultSize>
            {__("Choose another image", "bears-accessibility")}
          </Button>
        )}
      />
    </MediaUploadCheck>
  );

  return (
    <div>
      {known ? (
        <>
          <p>{__("BEARS puts this still picture in place of the animation:", "bears-accessibility")}</p>
          {still.preview && <img className="bears-still__img" src={still.preview} alt="" />}
          {still.count > 1 && (
            <div className="bears-still__pager">
              <Button icon={chevronLeft} label={__("Previous frame", "bears-accessibility")} size="small" disabled={still.index === 0} accessibleWhenDisabled onClick={() => still.setIndex(still.index - 1)} />
              <span aria-live="polite">
                {sprintf(/* translators: 1: frame number, 2: number of frames */ __("Frame %1$d of %2$d", "bears-accessibility"), still.index + 1, still.count)}
              </span>
              <Button icon={chevronRight} label={__("Next frame", "bears-accessibility")} size="small" disabled={still.index >= still.count - 1} accessibleWhenDisabled onClick={() => still.setIndex(still.index + 1)} />
            </div>
          )}
          {state === "failed" && (
            <Notice spokenMessage="" status="warning" isDismissible={false}>
              {__("BEARS could not make a still image of this file. Choose another image instead.", "bears-accessibility")}
            </Notice>
          )}
          {chooser}
          <ApplyButton
            label={__("Replace with a still image", "bears-accessibility")}
            onClick={toStill}
            disabled={state === "busy"}
          />
        </>
      ) : (
        <>
          <p>{__("Replace it with a still image:", "bears-accessibility")}</p>
          {chooser}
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
    // Flashing is dangerous however short the animation is (WCAG 2.3.1).
    if (known && timing.flashes > 3) {
      return {
        severity: SEVERITY.ERROR,
        title: __("This animated image flashes", "bears-accessibility"),
        impact: __("Fast flashing can trigger seizures.", "bears-accessibility"),
        wcag: "2.3.1",
        level: "A",
        what: __("Animated GIF that flashes more than three times a second.", "bears-accessibility"),
        why: __("Content must not flash more than three times within one second.", "bears-accessibility"),
        fixComponent: <GifFix block={block} iframeBody={iframeBody} timing={timing} />,
        block,
        facts: [[__("Flashes per second", "bears-accessibility"), timing.flashes]],
      };
    }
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

/* ---------------- VideoCaptions (1.2.2) ---------------- */

const CaptionsFix = ({ block, iframeBody, ctx }) => {
  const { updateBlockAttributes } = useBlockActions();
  const [file, setFile] = useState({ url: "", name: "" });
  // One main button: the AI draft's "Save and add", unless a file is chosen.
  const [drafted, setDrafted] = useState(false);
  const lang = contentLanguage(ctx.doc.docText()) || "en";
  const label = languageName(lang) || lang;

  const apply = (src = file.url) => {
    const tracks = [
      ...(block.attributes.tracks || []),
      { src, kind: "captions", srclang: lang.split("-")[0], label, default: true },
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
      {isAiAvailable() && settings.ai.audio !== false && <AiCaptions url={block.attributes.src} lang={lang} onSave={apply} onDraft={() => setDrafted(true)} hideSave={!!file.url} />}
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
      {(!drafted || file.url) && (
        <ApplyButton
          label={__("Add captions", "bears-accessibility")}
          onClick={() => apply()}
          disabled={!file.url.trim()}
          hint={__("Choose a captions file first.", "bears-accessibility")}
        />
      )}
      <ReviewedButton block={block} iframeBody={iframeBody} ruleId="VideoCaptions" />
    </div>
  );
};

/** A Video block next to the Media & Text's text, on the same side. */
const asColumns = (block) => {
  const a = block.attributes;
  const video = createBlock("core/column", {}, [createBlock("core/video", { src: a.mediaUrl, id: a.mediaId })]);
  const text = createBlock("core/column", {}, block.innerBlocks.map((b) => cloneBlock(b)));
  const columns = a.mediaPosition === "right" ? [text, video] : [video, text];
  return createBlock("core/columns", a.anchor ? { anchor: a.anchor } : {}, columns);
};

const MediaTextVideoFix = ({ block, iframeBody }) => {
  const { replaceBlock } = useBlockActions();
  return (
    <div>
      <p>
        {__(
          "A Media & Text block cannot hold captions. Move the video into a Video block next to the same text, then add captions to it.",
          "bears-accessibility",
        )}
      </p>
      <ApplyButton
        label={__("Move it into a Video block", "bears-accessibility")}
        onClick={() => {
          HighlightBlock(block, iframeBody, false);
          return replaceBlock(block.clientId, asColumns(block));
        }}
      />
      <ReviewedButton block={block} iframeBody={iframeBody} ruleId="VideoCaptions" />
    </div>
  );
};

export const VideoCaptions = (block, iframeBody, ctx) => {
  if (block.name === "core/media-text") {
    if (block.attributes?.mediaType !== "video" || !block.attributes?.mediaUrl || isReviewed(block, "VideoCaptions")) return null;
    return {
      severity: SEVERITY.WARNING,
      what: __("This video has no captions.", "bears-accessibility"),
      why: __(
        "Deaf and hard of hearing visitors need captions to follow what is said, and many people watch videos with the sound off.",
        "bears-accessibility",
      ),
      fixComponent: <MediaTextVideoFix block={block} iframeBody={iframeBody} />,
      block,
    };
  }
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

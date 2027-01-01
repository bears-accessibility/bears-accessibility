/**
 * Collects the INPUT of R1 (alt text) for one image block:
 * image ref, existing alt, language (step 0), surrounding text, caption,
 * link / parent context. Attachment metadata is added on the server.
 */
import { contentLanguage, elementLanguage } from "../../core/language";
import { hash, toPlainText } from "../../core/text";

export const altKeyOf = (block) => (block.name === "core/media-text" ? "mediaAlt" : "alt");

/** Pictures the AI can look at (see Image_Loader on the server): no SVG. */
export const isAiReadableImage = (url) =>
  !!url && !/^data:image\/svg|\.(svgz?|bmp|ico|tiff?|heic|heif)(?:[?#]|$)/i.test(url);

export const imageRefOf = (block) => {
  const a = block.attributes || {};
  if (block.name === "core/media-text") return { id: a.mediaId, url: a.mediaUrl };
  // A Cover with a video behind it has no picture to describe.
  if (block.name === "core/cover" && a.backgroundType && a.backgroundType !== "image") return { id: undefined, url: undefined };
  return { id: a.id, url: a.url };
};

export const buildImagePayload = (block, ctx) => {
  const a = block.attributes || {};
  const { doc, iframeBody } = ctx;
  const parent = doc.parentOf(block);
  const element = iframeBody?.querySelector(`[data-block="${block.clientId}"]`) || null;

  let { before, after } = doc.surroundingText(block);
  // Text placed ON the image (cover) or next to it (media & text) is adjacent text.
  if (block.name === "core/cover" || block.name === "core/media-text") {
    const inner = (block.innerBlocks || []).map((b) => doc.textOf(b)).join(" ");
    after = `${inner} ${after}`.trim();
  }

  const elementLang = element ? elementLanguage(element) : null;
  const language = elementLang
    ? { lang: elementLang, source: "element", confident: true, warning: null }
    : { lang: contentLanguage(doc.docText()), source: "content", confident: true, warning: null };

  const { id, url } = imageRefOf(block);
  const href = a.href || "";

  return {
    language,
    payload: {
      attachment_id: id || 0,
      url: url || "",
      lang: language.lang || "",
      lang_confident: language.confident,
      context: {
        block_name: block.name,
        existing_alt: a[altKeyOf(block)] || "",
        caption: toPlainText(a.caption),
        post_title: doc.postTitle,
        heading: doc.nearestHeading(block),
        before_text: before,
        after_text: after,
        in_gallery: parent?.name === "core/gallery",
        parent_block: parent?.name || "",
        link: href
          ? {
              href,
              destination: a.linkDestination || "custom",
              new_tab: a.linkTarget === "_blank",
            }
          : null,
      },
    },
  };
};

/**
 * Stable key of an image's AI suggestion: the image and the context the AI saw
 * that matters most (caption, link, nearest heading). Survives reloads and
 * changes elsewhere in the post; a new image or caption gets a new suggestion.
 */
export const imageKey = (block, doc) => {
  const a = block.attributes || {};
  return hash([imageRefOf(block).url || "", toPlainText(a.caption), a.href || "", doc.nearestHeading(block)]);
};

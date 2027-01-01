/**
 * Where BEARS is working (post content or a site editor entity) and which
 * blocks belong to it.
 */
import { settings } from "./settings";
import { expandFootnotes, expandHtmlBlock } from "./htmlSource";
import { asShown } from "./synced";
import { galleryIds } from "./shortcodes";
import { rawBlockHtml, toHtml, toPlainText } from "./text";

const TEMPLATE_TYPES = /^wp_(template|template_part|navigation|block)$/;

export const isTemplateType = (postType) => TEMPLATE_TYPES.test(postType || "");

/** Children of the blocks whose inner blocks are stored outside of them. */
const outsideChildren = new WeakMap();
export const childrenOf = (block) => outsideChildren.get(block) || block.innerBlocks || [];

/**
 * Flat, document-ordered block list of what is being edited.
 *
 * Template parts and menus keep their blocks outside the parent block, so they
 * are asked for separately. In a page shown together with its template, only
 * the page's own content is checked.
 */
const VIEWPORTS = ["mobile", "tablet", "desktop"];

/** Hidden with the block's visibility setting, on every screen size. */
export const isHiddenBlock = (block) => {
  const visibility = block.attributes?.metadata?.blockVisibility;
  if (visibility === false) return true;
  return !!visibility?.viewport && VIEWPORTS.every((size) => visibility.viewport[size] === false);
};

export const readBlocks = (select, postType) => {
  const editor = select("core/block-editor");
  const template = isTemplateType(postType);
  const walk = (list, pattern) =>
    (list || []).flatMap((block) => {
      if (isHiddenBlock(block)) return [];
      // A synced pattern keeps its blocks in its own post (see synced.js).
      const synced = block.name === "core/block" && !!block.attributes?.ref;
      const outside = synced || (template
        ? block.name === "core/template-part" || block.name === "core/navigation"
        : block.name === "core/post-content");
      // Custom HTML and Classic: checked element by element (see htmlSource.js).
      const html = block.name === "core/html" || block.name === "core/freeform";
      const inner = synced ? { ref: block.attributes.ref, content: block.attributes.content } : pattern;
      const footnotes = block.name === "core/footnotes";
      let children = block.innerBlocks;
      if (outside) children = editor.getBlocks(block.clientId) || [];
      else if (html) children = expandHtmlBlock(block);
      else if (footnotes) children = expandFootnotes(block, select("core/editor")?.getEditedPostAttribute?.("meta")?.footnotes);
      if (inner) children = (children || []).map((child) => asShown(child, inner.ref, inner.content));
      if (outside || html || footnotes || inner) outsideChildren.set(block, children);
      if (html || footnotes) return [block, ...children];
      return [block, ...walk(children, inner)];
    });
  const all = walk(editor.getBlocks());
  if (!template) {
    const content = all.find((b) => b.name === "core/post-content");
    if (content) return walk(editor.getBlocks(content.clientId));
  }
  return all;
};

/** Nothing written yet: no blocks, or empty paragraphs only. */
export const isEmptyContent = (blocks) =>
  (blocks || []).every(
    (b) => b.name === "core/paragraph" && !toPlainText(b.attributes?.content).trim() && !/<img\b/i.test(toHtml(b.attributes?.content)),
  );

const contentOf = (record) =>
  typeof record?.content === "function" ? record.content(record) : String(record?.content?.raw ?? record?.content ?? "");

/** Does a template (or one of its parts) show the page title? Null if not loaded. */
const showsTitle = (core, record, depth = 0) => {
  const html = contentOf(record);
  if (!html) return null;
  if (/<!-- wp:post-title\b/.test(html)) return true;
  if (depth) return false;
  for (const [, json] of html.matchAll(/<!-- wp:template-part (\{.*?\}) \/?-->/g)) {
    const { slug, theme } = JSON.parse(json);
    const name = theme || core.getCurrentTheme?.()?.stylesheet;
    const part = name && slug ? core.getEditedEntityRecord("postType", "wp_template_part", `${name}//${slug}`) : null;
    if (part && showsTitle(core, part, 1)) return true;
  }
  return false;
};

/**
 * What the rules need to know about the site beyond the blocks. Returned as a
 * string, so that an unchanged result does not trigger a new scan.
 */
export const readSite = (select, blocks) => {
  const core = select("core");
  const site = { name: settings.siteName, logo: null, menus: {}, areas: {}, titleShown: true, galleries: {} };
  if (!core?.getEntityRecord) return JSON.stringify(site);
  const editor = select("core/editor");
  const featuredId = !isTemplateType(editor?.getCurrentPostType?.()) && editor?.getEditedPostAttribute?.("featured_media");
  const featured = featuredId ? core.getEntityRecord("postType", "attachment", featuredId) : null;
  if (featured) {
    site.featured = {
      id: featuredId,
      alt: featured.alt_text || "",
      title: featured.title?.rendered || "",
      src: featured.media_details?.sizes?.medium?.source_url || featured.source_url || "",
    };
  }
  const templateId = !isTemplateType(editor?.getCurrentPostType?.()) && editor?.getCurrentTemplateId?.();
  if (templateId) {
    const template = core.getEditedEntityRecord("postType", "wp_template", templateId);
    if (template) site.titleShown = showsTitle(core, template) !== false;
  }
  for (const block of blocks) {
    const { name, clientId, attributes: a = {} } = block;
    if (name === "core/freeform") {
      for (const id of galleryIds(rawBlockHtml(block))) {
        const media = core.getEntityRecord("postType", "attachment", id);
        if (media) {
          site.galleries[id] = {
            alt: media.alt_text || "",
            title: media.title?.rendered || "",
            src: media.media_details?.sizes?.thumbnail?.source_url || media.source_url || "",
          };
        }
      }
    } else if (name === "core/site-logo") {
      // Readable by those who can manage the site (the site editor's users).
      const options = core.getEntityRecord("root", "site");
      if (!options) continue;
      site.name = options.title || "";
      const media = options.site_logo ? core.getEntityRecord("postType", "attachment", options.site_logo) : null;
      if (media) site.logo = { id: options.site_logo, alt: media.alt_text || "" };
    } else if (name === "core/navigation" && a.ref) {
      site.menus[clientId] = core.getEditedEntityRecord("postType", "wp_navigation", a.ref)?.title || "";
    } else if (name === "core/template-part") {
      const theme = a.theme || core.getCurrentTheme?.()?.stylesheet;
      const part = theme && a.slug
        ? core.getEditedEntityRecord("postType", "wp_template_part", `${theme}//${a.slug}`)
        : null;
      site.areas[clientId] = a.area || part?.area || "";
    }
  }
  return JSON.stringify(site);
};

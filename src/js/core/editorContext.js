/**
 * Where BEARS is working (post content or a site editor entity) and which
 * blocks belong to it.
 */
import { settings } from "./settings";
import { expandHtmlBlock } from "./htmlSource";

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
export const readBlocks = (select, postType) => {
  const editor = select("core/block-editor");
  const template = isTemplateType(postType);
  const walk = (list) =>
    (list || []).flatMap((block) => {
      const outside = template
        ? block.name === "core/template-part" || block.name === "core/navigation"
        : block.name === "core/post-content";
      const html = block.name === "core/html";
      let children = block.innerBlocks;
      if (outside) children = editor.getBlocks(block.clientId) || [];
      else if (html) children = expandHtmlBlock(block);
      if (outside || html) outsideChildren.set(block, children);
      if (html) return [block, ...children];
      return [block, ...walk(children)];
    });
  const all = walk(editor.getBlocks());
  if (!template) {
    const content = all.find((b) => b.name === "core/post-content");
    if (content) return walk(editor.getBlocks(content.clientId));
  }
  return all;
};

/**
 * What the rules need to know about the site beyond the blocks. Returned as a
 * string, so that an unchanged result does not trigger a new scan.
 */
export const readSite = (select, blocks) => {
  const core = select("core");
  const site = { name: settings.siteName, logo: null, menus: {}, areas: {} };
  if (!core?.getEntityRecord) return JSON.stringify(site);
  for (const { name, clientId, attributes: a = {} } of blocks) {
    if (name === "core/site-logo") {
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

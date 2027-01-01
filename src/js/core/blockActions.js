/**
 * The one place where fixes change the document.
 *
 * A clientId is either a real block or an element of a Custom HTML block (see
 * htmlSource.js). Rules call these actions and need not know which.
 */
import { useMemo } from "@wordpress/element";
import { __ } from "@wordpress/i18n";
import { dispatch, select, useDispatch } from "@wordpress/data";
import { escapeAttribute } from "@wordpress/escape-html";
import { getBlockContent } from "@wordpress/blocks";
import { footnotesFromHtml, footnotesHtml, hostHtml, hostIdOf, isVirtualId, refOf, spliceElements, writeAttributes } from "./htmlSource";

/** The anchor and the look of a text block, for the block that replaces it. */
export const carriedAttributes = (attributes = {}) => {
  const out = {};
  ["anchor", "align", "textColor", "backgroundColor", "gradient", "borderColor", "fontSize", "fontFamily", "style"].forEach(
    (key) => attributes[key] && (out[key] = attributes[key]),
  );
  const className = (attributes.className || "").replace(/\bhas-text-align-\S+/g, "").trim();
  if (className) out.className = className;
  if (attributes.metadata?.name) out.metadata = { name: attributes.metadata.name };
  return out;
};

/** New blocks as plain HTML, to be placed inside a Custom HTML block. */
export const blocksToHtml = (blocks) =>
  []
    .concat(blocks)
    .map((block) => {
      const html = getBlockContent(block).replace(/<!--\s*\/?wp:[\s\S]*?-->/g, "").trim();
      const pdf = block.attributes?.metadata?.bearsPdf;
      // Kept with the HTML too: the content of this PDF is on the page.
      return pdf ? html.replace(/^<([a-z0-9]+)/i, `<$1 data-bears-pdf="${escapeAttribute(pdf)}"`) : html;
    })
    .join("\n");

/** Says why nothing happened: WordPress ignores changes to locked blocks silently. */
const refuse = () => {
  dispatch("core/notices")?.createWarningNotice(
    __("This block is locked, so BEARS did not change it. Unlock it in the editor, then try again.", "bears-accessibility"),
    { id: "bears-locked", type: "snackbar" },
  );
  return false;
};

/** A synced pattern's content is changed in the pattern, not in the post. */
const refuseSynced = () => {
  dispatch("core/notices")?.createWarningNotice(
    __("This is part of a synced pattern. Change it in the pattern.", "bears-accessibility"),
    { id: "bears-synced", type: "snackbar" },
  );
  return false;
};

export const createBlockActions = (blockEditor) => {
  const editor = () => select("core/block-editor");
  const inPattern = (clientId) => !!editor().getBlockParentsByBlockName?.(hostIdOf(clientId), "core/block")?.length;
  const rootOf = (clientId) => editor().getBlockRootClientId(clientId) || "";
  const fits = (blocks, root) => [].concat(blocks).every((b) => editor().canInsertBlockType(b.name, root || undefined));
  const removable = (ids) => editor().canRemoveBlocks([].concat(ids));

  const editFootnotes = (change) => {
    const meta = select("core/editor").getEditedPostAttribute("meta") || {};
    const html = footnotesHtml(meta.footnotes);
    const next = change(html);
    if (next === html) return false;
    dispatch("core/editor").editPost({ meta: { ...meta, footnotes: footnotesFromHtml(next, meta.footnotes) } });
    return true;
  };

  /** Rewrites the HTML of the Custom HTML block behind `clientId`. */
  const editHtml = (clientId, change) => {
    const hostId = hostIdOf(clientId);
    const host = editor().getBlock(hostId);
    if (!host) return false;
    if (host.name === "core/footnotes") return editFootnotes(change);
    const html = hostHtml(host);
    const next = change(html);
    if (next === html) return false;
    // WordPress 7.1+ keeps the HTML as the block's inner content and has
    // deprecated the `content` attribute; older versions only know the latter.
    const usesInnerContent = host.name !== "core/freeform" && !host.attributes?.content && Array.isArray(host.innerContent) && !host.innerBlocks?.length;
    if (usesInnerContent) blockEditor.updateBlock(hostId, { innerContent: [next] });
    else blockEditor.updateBlockAttributes(hostId, { content: next });
    return true;
  };
  const splice = (ids, blocks, where, keep) => {
    const list = ids.map(refOf);
    if (list.some((ref) => !ref)) return false;
    // A footnote is one piece of text: nothing can be added or swapped in it.
    if (editor().getBlockName(list[0].hostId) === "core/footnotes") {
      dispatch("core/notices")?.createWarningNotice(__("This is a footnote. Change it in the Footnotes block.", "bears-accessibility"), {
        id: "bears-footnote",
        type: "snackbar",
      });
      return false;
    }
    return editHtml(ids[0], (html) => spliceElements(html, list, blocks ? blocksToHtml(blocks) : "", where, keep));
  };

  /**
   * Where new blocks can go before (0) or after (1) a block: next to it, or
   * next to the block around it when that one takes no such blocks (a
   * Gallery, a locked pattern). Null if nowhere.
   */
  const placeFor = (clientId, blocks, offset) => {
    for (let id = clientId; id; id = rootOf(id)) {
      const root = rootOf(id);
      if (fits(blocks, root)) return { root: root || undefined, index: editor().getBlockIndex(id) + offset };
      // A page shown inside its template: stay in the page's own content.
      if (editor().getBlockName(root) === "core/post-content") break;
    }
    return null;
  };

  const insertNextTo = (block, blocks, offset) => {
    const { clientId } = block;
    if (inPattern(clientId)) return refuseSynced();
    if (isVirtualId(clientId)) return splice([clientId], blocks, offset ? "after" : "before");
    const place = placeFor(clientId, blocks, offset);
    if (!place) return refuse();
    blockEditor.insertBlocks(blocks, place.index, place.root, false);
    return true;
  };

  const replace = (clientIds, blocks, options) => {
    const ids = [].concat(clientIds);
    if (inPattern(ids[0])) return refuseSynced();
    if (isVirtualId(ids[0])) return splice(ids, blocks, "replace", options?.keepAttributes);
    if (!removable(ids) || !fits(blocks, rootOf(ids[0]))) return refuse();
    blockEditor.replaceBlocks(ids, blocks);
    return true;
  };

  const remove = (clientIds, selectPrevious) => {
    const ids = [].concat(clientIds);
    if (inPattern(ids[0])) return refuseSynced();
    if (isVirtualId(ids[0])) return splice(ids, null);
    if (!removable(ids)) return refuse();
    blockEditor.removeBlocks(ids, selectPrevious);
    return true;
  };

  return {
    updateBlockAttributes: (clientId, attrs) => {
      if (inPattern(clientId)) return refuseSynced();
      if (!isVirtualId(clientId)) {
        blockEditor.updateBlockAttributes(clientId, attrs);
        return true;
      }
      const ref = refOf(clientId);
      return !!ref && editHtml(clientId, (html) => writeAttributes(html, ref, attrs));
    },
    /** Changes several blocks at once: [{ clientId, attributes }]. One undo step for real blocks. */
    updateMany: (all) => {
      const changes = all.filter((c) => !inPattern(c.clientId));
      if (changes.length < all.length) refuseSynced();
      const real = changes.filter((c) => !isVirtualId(c.clientId));
      if (real.length) {
        blockEditor.updateBlockAttributes(
          real.map((c) => c.clientId),
          Object.fromEntries(real.map((c) => [c.clientId, c.attributes])),
          { uniqueByBlock: true },
        );
      }
      changes.filter((c) => isVirtualId(c.clientId)).forEach((c) => {
        const ref = refOf(c.clientId);
        if (ref) editHtml(c.clientId, (html) => writeAttributes(html, ref, c.attributes));
      });
      return true;
    },
    /** Writes the whole HTML of a Custom HTML or Classic block (one undo step). */
    setHtml: (clientId, html) => editHtml(clientId, () => html),
    replaceBlock: replace,
    replaceBlocks: replace,
    removeBlock: remove,
    removeBlocks: remove,
    insertBefore: (block, blocks) => insertNextTo(block, blocks, 0),
    insertAfter: (block, blocks) => insertNextTo(block, blocks, 1),
    /** Can blocks be added next to this one? */
    canInsertAfter: (block, blocks) => isVirtualId(block.clientId) || !!placeFor(block.clientId, blocks, 1),
    replaceInnerBlocks: (...args) => blockEditor.replaceInnerBlocks(...args),
    selectBlock: (clientId) => blockEditor.selectBlock(hostIdOf(clientId)),
  };
};

export const useBlockActions = () => {
  const blockEditor = useDispatch("core/block-editor");
  return useMemo(() => createBlockActions(blockEditor), [blockEditor]);
};

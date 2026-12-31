/**
 * The one place where fixes change the document.
 *
 * A clientId is either a real block or an element of a Custom HTML block (see
 * htmlSource.js). Rules call these actions and need not know which.
 */
import { useMemo } from "@wordpress/element";
import { select, useDispatch } from "@wordpress/data";
import { getBlockContent } from "@wordpress/blocks";
import { hostIdOf, isVirtualId, refOf, spliceElements, writeAttributes } from "./htmlSource";
import { rawBlockHtml } from "./text";

/** New blocks as plain HTML, to be placed inside a Custom HTML block. */
export const blocksToHtml = (blocks) =>
  []
    .concat(blocks)
    .map((block) => getBlockContent(block).replace(/<!--\s*\/?wp:[\s\S]*?-->/g, "").trim())
    .join("\n");

export const createBlockActions = (dispatch) => {
  const editor = () => select("core/block-editor");

  /** Rewrites the HTML of the Custom HTML block behind `clientId`. */
  const editHtml = (clientId, change) => {
    const hostId = hostIdOf(clientId);
    const host = editor().getBlock(hostId);
    if (!host) return;
    const html = rawBlockHtml(host);
    const next = change(html);
    if (next === html) return;
    // WordPress 7.1+ keeps the HTML as the block's inner content and has
    // deprecated the `content` attribute; older versions only know the latter.
    const usesInnerContent = !host.attributes?.content && Array.isArray(host.innerContent) && !host.innerBlocks?.length;
    if (usesInnerContent) dispatch.updateBlock(hostId, { innerContent: [next] });
    else dispatch.updateBlockAttributes(hostId, { content: next });
  };
  const splice = (ids, blocks, where) => {
    const list = ids.map(refOf);
    if (list.some((ref) => !ref)) return;
    editHtml(ids[0], (html) => spliceElements(html, list, blocks ? blocksToHtml(blocks) : "", where));
  };

  const insertNextTo = (block, blocks, offset) => {
    const { clientId } = block;
    if (isVirtualId(clientId)) return splice([clientId], blocks, offset ? "after" : "before");
    return dispatch.insertBlocks(
      blocks,
      editor().getBlockIndex(clientId) + offset,
      editor().getBlockRootClientId(clientId) || undefined,
      false,
    );
  };

  return {
    updateBlockAttributes: (clientId, attrs) => {
      if (!isVirtualId(clientId)) return dispatch.updateBlockAttributes(clientId, attrs);
      const ref = refOf(clientId);
      if (ref) editHtml(clientId, (html) => writeAttributes(html, ref, attrs));
    },
    /** Writes the whole HTML of a Custom HTML or Classic block (one undo step). */
    setHtml: (clientId, html) => editHtml(clientId, () => html),
    replaceBlock: (clientId, blocks) =>
      isVirtualId(clientId) ? splice([clientId], blocks) : dispatch.replaceBlock(clientId, blocks),
    replaceBlocks: (clientIds, blocks) => {
      const ids = [].concat(clientIds);
      return isVirtualId(ids[0]) ? splice(ids, blocks) : dispatch.replaceBlocks(clientIds, blocks);
    },
    removeBlock: (clientId, selectPrevious) =>
      isVirtualId(clientId) ? splice([clientId], null) : dispatch.removeBlock(clientId, selectPrevious),
    removeBlocks: (clientIds, selectPrevious) => {
      const ids = [].concat(clientIds);
      return isVirtualId(ids[0]) ? splice(ids, null) : dispatch.removeBlocks(clientIds, selectPrevious);
    },
    insertBefore: (block, blocks) => insertNextTo(block, blocks, 0),
    insertAfter: (block, blocks) => insertNextTo(block, blocks, 1),
    replaceInnerBlocks: (...args) => dispatch.replaceInnerBlocks(...args),
    selectBlock: (clientId) => dispatch.selectBlock(hostIdOf(clientId)),
  };
};

export const useBlockActions = () => {
  const dispatch = useDispatch("core/block-editor");
  return useMemo(() => createBlockActions(dispatch), [dispatch]);
};

/**
 * Blocks shown by a synced pattern (core/block). They are part of the page, so
 * they are checked, but their content belongs to the pattern: it is fixed
 * there (see SyncedFix), not in the post.
 */
const owners = new WeakMap(); // shown block -> pattern ID
const copies = new WeakMap(); // pattern block -> { content, copy }

export const syncedRefOf = (block) => (block ? owners.get(block) : undefined);

/** The block as this use of the pattern shows it: its overrides applied. */
export const asShown = (block, ref, content) => {
  const override = content?.[block.attributes?.metadata?.name];
  let shown = block;
  if (override) {
    const cached = copies.get(block);
    if (cached?.content === override) shown = cached.copy;
    else {
      shown = { ...block, attributes: { ...block.attributes, ...override } };
      copies.set(block, { content: override, copy: shown });
    }
  }
  owners.set(shown, ref);
  return shown;
};

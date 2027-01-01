const setsColor = (a = {}) =>
  !!(a.textColor || a.backgroundColor || a.style?.color?.text || a.style?.color?.background || a.iconColor || a.iconBackgroundColor);

/**
 * Text that only inherits low-contrast colors is reported once: on the
 * Group, List or Quote around it.
 */
export const inheritedColors = (problems, parentOf) => {
  const reported = new Map(problems.filter((p) => p.contrast).map((p) => [p.block.clientId, p.contrast]));
  return problems.filter((p) => {
    if (!p.contrast || setsColor(p.block.attributes)) return true;
    for (let parent = parentOf(p.block); parent; parent = parentOf(parent)) {
      const above = reported.get(parent.clientId);
      if (above?.colors === p.contrast.colors && above.required >= p.contrast.required) return false;
    }
    return true;
  });
};

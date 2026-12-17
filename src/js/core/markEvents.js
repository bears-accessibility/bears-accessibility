/**
 * "This is not a problem here" was clicked on the current card. The sidebar
 * listens, so an issue marked this way is not counted as fixed.
 */
const listeners = new Set();
export const onMarked = (fn) => {
  listeners.add(fn);
  return () => listeners.delete(fn);
};
export const emitMarked = () => listeners.forEach((fn) => fn());

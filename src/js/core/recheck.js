/**
 * Some checks read the rendered editor (computed colours of a button, the
 * page background). After a fix the block attributes change at once, but the
 * canvas is re-rendered a moment later – so the check is asked to run again
 * shortly after every fix, otherwise the card would stay until the next edit.
 */
const listeners = new Set();
export const onRecheck = (fn) => {
  listeners.add(fn);
  return () => listeners.delete(fn);
};
const emit = () => listeners.forEach((fn) => fn());
export const requestRecheck = () => {
  [60, 250, 700].forEach((ms) => setTimeout(emit, ms));
};

import { hostIdOf } from "./core/htmlSource";
const SEVERITY_CLASSES = ["error", "warning", "suggestion"].map(
  (s) => `bears-accessibility-highlighted-block--${s}`,
);

const HighlightBlock = (block, iframeBody, highlight, severity = "error", scroll = true) => {
  if (!block || !iframeBody) return; // page-level issues have no block
  const element = iframeBody.querySelector(`[data-block="${hostIdOf(block.clientId)}"]`);
  if (!element) return;

  element.classList.remove(...SEVERITY_CLASSES);
  if (highlight) {
    element.classList.add("bears-accessibility-highlighted-block", `bears-accessibility-highlighted-block--${severity}`);
    if (scroll) {
      element.scrollIntoView({
        behavior: "smooth",
        block: "center",
      });
    }
  } else {
    element.classList.remove("bears-accessibility-highlighted-block");
  }
};

export default HighlightBlock;

/** Removes every BEARS block outline and text mark from the canvas. */
export const clearHighlights = (iframeBody) => {
  if (!iframeBody) return;
  iframeBody.querySelectorAll(".bears-accessibility-highlighted-block").forEach((el) =>
    el.classList.remove("bears-accessibility-highlighted-block", ...SEVERITY_CLASSES),
  );
  iframeBody.querySelectorAll(".bears-accessibility-highlighted-text").forEach((el) =>
    el.classList.remove("bears-accessibility-highlighted-text"),
  );
};

/**
 * Marks the exact words a card is about (a link, an underlined phrase) inside
 * the highlighted block. One mark at a time; an empty text only clears it.
 */
export const markText = (block, iframeBody, text) => {
  iframeBody?.querySelectorAll(".bears-accessibility-highlighted-text").forEach((el) =>
    el.classList.remove("bears-accessibility-highlighted-text"),
  );
  if (!text || !block || !iframeBody) return;
  const element = iframeBody.querySelector(`[data-block="${hostIdOf(block.clientId)}"]`);
  if (!element) return;
  const norm = (s) => (s || "").replace(/\s+/g, " ").trim();
  const target = [...element.querySelectorAll("mark, font, small, span[style], span[class], a, u, strong, em")].find((el) => norm(el.textContent) === norm(text));
  target?.classList.add("bears-accessibility-highlighted-text");
};

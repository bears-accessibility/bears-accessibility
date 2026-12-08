const SEVERITY_CLASSES = ["error", "warning", "suggestion"].map(
  (s) => `bears-accessibility-highlighted-block--${s}`,
);

const HighlightBlock = (block, iframeBody, highlight, severity = "error") => {
  const element = iframeBody.querySelector(`[data-block="${block.clientId}"]`);
  if (!element) return;

  element.classList.remove(...SEVERITY_CLASSES);
  if (highlight) {
    element.classList.add("bears-accessibility-highlighted-block", `bears-accessibility-highlighted-block--${severity}`);
    element.scrollIntoView({
      behavior: "smooth",
      block: "center",
    });
  } else {
    element.classList.remove("bears-accessibility-highlighted-block");
  }
};

export default HighlightBlock;

const HighlightBlock = (block, iframeBody, highlight) => {
  const element = iframeBody.querySelector(`[data-block="${block.clientId}"]`);
  if (!element) return;

  if (highlight) {
    element.classList.add("bears-accessibility-highlighted-block");
    element.scrollIntoView({
      behavior: "smooth",
      block: "center",
    });
  } else {
    element.classList.remove("bears-accessibility-highlighted-block");
  }
};

export default HighlightBlock;

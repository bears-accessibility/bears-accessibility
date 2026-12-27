import { clearHighlights } from "./HighlightBlock";

/** Removes the outlines from the canvas while the panel is closed. */
const CleanUpComponent = ({ iframeBody }) => {
  clearHighlights(iframeBody);
  return null;
};

export default CleanUpComponent;

import { useDispatch } from "@wordpress/data";
import { clearHighlights } from "./HighlightBlock";

const CleanUpComponent = ({ iframeBody }) => {
  const { unlockPostSaving } = useDispatch("core/editor");

  clearHighlights(iframeBody);

  unlockPostSaving("problems-lock");
  return null;
};

export default CleanUpComponent;

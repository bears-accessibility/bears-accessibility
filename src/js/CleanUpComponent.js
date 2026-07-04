import { useDispatch } from "@wordpress/data";

const CleanUpComponent = ({ iframeBody }) => {
  const { unlockPostSaving } = useDispatch("core/editor");

  iframeBody
    .querySelector(".bears-accessibility-highlighted-block")
    ?.classList.remove("bears-accessibility-highlighted-block");

  unlockPostSaving("problems-lock");
};

export default CleanUpComponent;

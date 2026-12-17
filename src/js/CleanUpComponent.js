import { useDispatch } from "@wordpress/data";

const CleanUpComponent = ({ iframeBody }) => {
  const { unlockPostSaving } = useDispatch("core/editor");

  iframeBody
    .querySelector(".bears-accessibility-highlighted-block")
    ?.classList.remove("bears-accessibility-highlighted-block");
  iframeBody
    .querySelectorAll(".bears-accessibility-highlighted-text")
    .forEach((el) => el.classList.remove("bears-accessibility-highlighted-text"));

  unlockPostSaving("problems-lock");
  return null;
};

export default CleanUpComponent;

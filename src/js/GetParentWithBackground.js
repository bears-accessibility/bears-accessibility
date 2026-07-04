import { getRGBAObject } from "./ColorHelper";

const GetParentWithBackground = (element) => {
  let parentWithBackground;
  let parent = element;

  while (!parentWithBackground) {
    const style = window.getComputedStyle(parent);
    const rgba = getRGBAObject(style.backgroundColor);
    if (rgba.opacity !== 0) {
      parentWithBackground = parent;
      break;
    }

    if (parent.parentElement) parent = parent.parentElement;
    else break;
  }

  return parentWithBackground;
};

export default GetParentWithBackground;

const hex2rgb = (hex) => {
  const [r, g, b] = hex.match(/\w\w/g).map((x) => parseInt(x, 16));
  return `rgb(${r},${g},${b})`;
};

const getRGBAObject = (color) => {
  const rgba = color.match(/\d+/g);
  return {
    red: parseInt(rgba[0]),
    green: parseInt(rgba[1]),
    blue: parseInt(rgba[2]),
    opacity: !!rgba[3] ? parseFloat(rgba[3]) : 1,
  };
};

const luminance = (color) => {
  const RED = 0.2126;
  const GREEN = 0.7152;
  const BLUE = 0.0722;
  const GAMMA = 2.4;

  if (color.startsWith("#")) {
    color = hex2rgb(color);
  }
  color = getRGBAObject(color);

  const adjustedColors = [color.red, color.green, color.blue].map((c) => {
    c = c / 255;

    return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, GAMMA);
  });

  return (
    adjustedColors[0] * RED +
    adjustedColors[1] * GREEN +
    adjustedColors[2] * BLUE
  );
};

const calculateContrast = (foreground, background) => {
  const lum1 = luminance(foreground);
  const lum2 = luminance(background);
  const brightest = Math.max(lum1, lum2);
  const darkest = Math.min(lum1, lum2);
  return (brightest + 0.05) / (darkest + 0.05);
};

const getParentWithBackground = (element) => {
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

export { calculateContrast, getParentWithBackground };

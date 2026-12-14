const hex2rgb = (hex) => {
  // #abc -> #aabbcc
  if (/^#[0-9a-f]{3}$/i.test(hex)) hex = "#" + hex.slice(1).split("").map((c) => c + c).join("");
  const [r, g, b] = hex.match(/\w\w/g).map((x) => parseInt(x, 16));
  return `rgb(${r},${g},${b})`;
};

const getRGBAObject = (color) => {
  const rgba = color.match(/[\d.]+/g); // [\d.] so that alpha "0.5" is not split into "0" and "5"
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

/* ---------- deterministic colour suggestion (no AI needed) ---------- */

const toRgbArray = (color) => {
  if (color.startsWith("#")) color = hex2rgb(color);
  const { red, green, blue } = getRGBAObject(color);
  return [red, green, blue];
};

const rgbToHsl = ([r, g, b]) => {
  r /= 255; g /= 255; b /= 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b);
  let h = 0, s = 0;
  const l = (max + min) / 2;
  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    h = max === r ? (g - b) / d + (g < b ? 6 : 0) : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
    h /= 6;
  }
  return [h, s, l];
};

const hslToHex = ([h, s, l]) => {
  const f = (n) => {
    const k = (n + h * 12) % 12;
    const a = s * Math.min(l, 1 - l);
    const c = l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1));
    return Math.round(c * 255).toString(16).padStart(2, "0");
  };
  return `#${f(0)}${f(8)}${f(4)}`;
};

/**
 * Closest colour (same hue and saturation, only lightness changed) that
 * reaches the required contrast against the background. Tries darker and
 * lighter directions and returns the smaller change, or null.
 */
const suggestAccessibleColor = (foreground, background, required = 4.5) => {
  const [h, s, l] = rgbToHsl(toRgbArray(foreground));
  const search = (dir) => {
    for (let step = 0; step <= 100; step++) {
      const nl = l + dir * step * 0.01;
      if (nl < 0 || nl > 1) return null;
      const candidate = hslToHex([h, s, nl]);
      if (calculateContrast(candidate, background) >= required + 0.05) return { candidate, step };
    }
    return null;
  };
  const options = [search(-1), search(1)].filter(Boolean).sort((a, b) => a.step - b.step);
  return options[0]?.candidate || null;
};

/** Distance between two colours in RGB space (0 = same). */
const colorDistance = (a, b) => {
  const [r1, g1, b1] = toRgbArray(a);
  const [r2, g2, b2] = toRgbArray(b);
  return Math.hypot(r1 - r2, g1 - g2, b1 - b2);
};

export { suggestAccessibleColor, getRGBAObject, colorDistance };

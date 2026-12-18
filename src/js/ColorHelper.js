/* ---------- reading CSS colors ----------
 * Browsers return computed colors in several notations: rgb(), but also
 * color(srgb …), oklch(), oklab() or lab() when a theme uses modern CSS
 * (color-mix(), relative colors, wide-gamut values). Every color is turned
 * into { red, green, blue, opacity } with 0–255 channels before any contrast
 * is calculated.
 */

const clamp255 = (v) => Math.max(0, Math.min(255, Math.round(v)));
const clamp01 = (v) => Math.max(0, Math.min(1, v));

/** Linear-light sRGB (0–1) → 0–255 sRGB channel. */
const fromLinear = (c) => clamp255(255 * (c <= 0.0031308 ? 12.92 * c : 1.055 * Math.pow(clamp01(c), 1 / 2.4) - 0.055));

/** A number token, with % or angle units resolved. `scale` is the value of 100%. */
const num = (token, scale = 1) => {
  if (token === undefined || token === "none") return 0;
  const t = String(token).trim();
  if (t.endsWith("%")) return (parseFloat(t) / 100) * scale;
  if (t.endsWith("deg")) return parseFloat(t);
  if (t.endsWith("rad")) return (parseFloat(t) * 180) / Math.PI;
  if (t.endsWith("turn")) return parseFloat(t) * 360;
  return parseFloat(t);
};

/** "fn(a b c / d)" or "fn(a, b, c, d)" → { fn, args: [a, b, c], alpha } */
const splitFunction = (color) => {
  const m = /^([a-z-]+)\((.*)\)$/i.exec(color.trim());
  if (!m) return null;
  let body = m[2].trim();
  let alpha;
  if (body.includes("/")) {
    const [main, a] = body.split("/");
    body = main;
    alpha = a.trim();
  }
  const args = body.split(/[\s,]+/).filter(Boolean);
  if (alpha === undefined && args.length === 4 && /^(rgba?|hsla?)$/i.test(m[1])) alpha = args.pop();
  return { fn: m[1].toLowerCase(), args, alpha: alpha === undefined ? 1 : clamp01(num(alpha, 1)) };
};

const oklabToRgb = (L, a, b) => {
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [
    fromLinear(4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s),
    fromLinear(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s),
    fromLinear(-0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s),
  ];
};

const labToRgb = (L, a, b) => {
  // CIE Lab (D50) → XYZ (D50) → XYZ (D65, Bradford) → linear sRGB.
  const fy = (L + 16) / 116;
  const fx = fy + a / 500;
  const fz = fy - b / 200;
  const e = 216 / 24389, k = 24389 / 27;
  const xr = fx ** 3 > e ? fx ** 3 : (116 * fx - 16) / k;
  const yr = L > k * e ? fy ** 3 : L / k;
  const zr = fz ** 3 > e ? fz ** 3 : (116 * fz - 16) / k;
  const X = xr * 0.96422, Y = yr, Z = zr * 0.82521;
  const x = 0.9554734527 * X - 0.0230985369 * Y + 0.0632593086 * Z;
  const y = -0.0283697093 * X + 1.0099954580 * Y + 0.0210413989 * Z;
  const z = 0.0123140016 * X - 0.0205076964 * Y + 1.3303659366 * Z;
  return [
    fromLinear(3.2409699419 * x - 1.5373831776 * y - 0.4986107603 * z),
    fromLinear(-0.9692436363 * x + 1.8759675015 * y + 0.0415550574 * z),
    fromLinear(0.0556300797 * x - 0.2039769589 * y + 1.0569715142 * z),
  ];
};

const hslToRgb = (h, s, l) => {
  h = (((h % 360) + 360) % 360) / 360;
  const f = (n) => {
    const k = (n + h * 12) % 12;
    const a = s * Math.min(l, 1 - l);
    return clamp255(255 * (l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1))));
  };
  return [f(0), f(8), f(4)];
};

/** Parses the notations above without the DOM; null if unknown. */
const parseColor = (input) => {
  if (!input || typeof input !== "string") return null;
  const color = input.trim().toLowerCase();
  if (color === "transparent") return { red: 0, green: 0, blue: 0, opacity: 0 };

  const hex = /^#([0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/.exec(color);
  if (hex) {
    let h = hex[1];
    if (h.length <= 4) h = h.split("").map((c) => c + c).join("");
    const v = h.match(/../g).map((x) => parseInt(x, 16));
    return { red: v[0], green: v[1], blue: v[2], opacity: v.length === 4 ? v[3] / 255 : 1 };
  }

  const f = splitFunction(color);
  if (!f || f.args.length < 3) return null;
  const [a, b, c] = f.args;
  let rgb = null;
  switch (f.fn) {
    case "rgb":
    case "rgba":
      rgb = [a, b, c].map((t) => clamp255(num(t, 255)));
      break;
    case "hsl":
    case "hsla":
      rgb = hslToRgb(num(a), num(b, 1) > 1 ? num(b) / 100 : num(b, 1), num(c, 1) > 1 ? num(c) / 100 : num(c, 1));
      break;
    case "color": {
      const space = a;
      const [x, y, z] = f.args.slice(1).map((t) => num(t, 1));
      if (space === "srgb" || space === "display-p3" || space === "a98-rgb" || space === "rec2020") {
        rgb = [x, y, z].map((v) => clamp255(v * 255)); // wide gamuts approximated as sRGB
      } else if (space === "srgb-linear") {
        rgb = [x, y, z].map(fromLinear);
      } else return null;
      break;
    }
    case "oklab":
      rgb = oklabToRgb(num(a, 1), num(b, 0.4), num(c, 0.4));
      break;
    case "oklch": {
      const L = num(a, 1), C = num(b, 0.4), H = (num(c) * Math.PI) / 180;
      rgb = oklabToRgb(L, C * Math.cos(H), C * Math.sin(H));
      break;
    }
    case "lab":
      rgb = labToRgb(num(a, 100), num(b, 125), num(c, 125));
      break;
    case "lch": {
      const L = num(a, 100), C = num(b, 150), H = (num(c) * Math.PI) / 180;
      rgb = labToRgb(L, C * Math.cos(H), C * Math.sin(H));
      break;
    }
    default:
      return null;
  }
  return { red: rgb[0], green: rgb[1], blue: rgb[2], opacity: f.alpha };
};

const cache = new Map();

/**
 * Any CSS color → { red, green, blue, opacity }. Named colors, var() and
 * color-mix() are resolved by the browser first. Unknown values give
 * opaque black, as before.
 */
const getRGBAObject = (color) => {
  const key = String(color || "");
  if (cache.has(key)) return cache.get(key);
  let result = parseColor(key);
  if (!result && typeof document !== "undefined" && document.body) {
    try {
      const probe = document.createElement("span");
      probe.style.display = "none";
      probe.style.color = key;
      document.body.appendChild(probe);
      const computed = window.getComputedStyle(probe).color;
      probe.remove();
      result = parseColor(computed);
      if (!result) {
        const canvas = document.createElement("canvas");
        canvas.width = canvas.height = 1;
        const ctx = canvas.getContext && canvas.getContext("2d");
        if (ctx) {
          ctx.fillStyle = computed || key;
          ctx.fillRect(0, 0, 1, 1);
          const [r, g, b, a] = ctx.getImageData(0, 0, 1, 1).data;
          result = { red: r, green: g, blue: b, opacity: a / 255 };
        }
      }
    } catch (e) {
      result = null;
    }
  }
  result = result || { red: 0, green: 0, blue: 0, opacity: 1 };
  if (cache.size > 500) cache.clear();
  cache.set(key, result);
  return result;
};

/** Normalized "rgb(r,g,b)" string, or "rgba(…)" when not opaque. */
const toRgbString = (color) => {
  const { red, green, blue, opacity } = getRGBAObject(color);
  return opacity < 1 ? `rgba(${red},${green},${blue},${opacity})` : `rgb(${red},${green},${blue})`;
};


const luminance = (color) => {
  const RED = 0.2126;
  const GREEN = 0.7152;
  const BLUE = 0.0722;
  const GAMMA = 2.4;

  const c = getRGBAObject(color);

  const adjustedColors = [c.red, c.green, c.blue].map((v) => {
    v = v / 255;

    return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, GAMMA);
  });

  return (
    adjustedColors[0] * RED +
    adjustedColors[1] * GREEN +
    adjustedColors[2] * BLUE
  );
};

/** `top` painted over the opaque color `under` (alpha compositing), as "rgb()". */
const over = (top, under) => {
  const t = getRGBAObject(top);
  if (t.opacity >= 1) return `rgb(${t.red},${t.green},${t.blue})`;
  const u = getRGBAObject(under);
  const mix = (a, b) => clamp255(a * t.opacity + b * (1 - t.opacity));
  return `rgb(${mix(t.red, u.red)},${mix(t.green, u.green)},${mix(t.blue, u.blue)})`;
};

/**
 * WCAG contrast ratio. Semi-transparent colors (themes use e.g. #0a0a0a08
 * for a faint gray surface) are blended first: the background over
 * `base` (white unless given), the text over that background.
 */
const calculateContrast = (foreground, background, base = "#ffffff") => {
  const bg = over(background, base);
  const fg = over(foreground, bg);
  const lum1 = luminance(fg);
  const lum2 = luminance(bg);
  const brightest = Math.max(lum1, lum2);
  const darkest = Math.min(lum1, lum2);
  return (brightest + 0.05) / (darkest + 0.05);
};

const getParentWithBackground = (element) => {
  let parentWithBackground;
  let parent = element;

  while (parent && !parentWithBackground) {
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

/**
 * The background a visitor sees behind `element`: semi-transparent layers
 * are blended over the ones below them, down to an opaque one (or white).
 * Returns an "rgb(r,g,b)" string.
 */
const getEffectiveBackground = (element) => {
  const layers = [];
  for (let node = element; node; node = node.parentElement) {
    const c = getRGBAObject(window.getComputedStyle(node).backgroundColor);
    if (c.opacity <= 0) continue;
    layers.push(c);
    if (c.opacity >= 1) break;
  }
  let [r, g, b] = [255, 255, 255];
  for (const layer of layers.reverse()) {
    const a = layer.opacity;
    r = layer.red * a + r * (1 - a);
    g = layer.green * a + g * (1 - a);
    b = layer.blue * a + b * (1 - a);
  }
  return `rgb(${clamp255(r)},${clamp255(g)},${clamp255(b)})`;
};

export { calculateContrast, getParentWithBackground, getEffectiveBackground, parseColor, toRgbString };

/* ---------- deterministic color suggestion (no AI needed) ---------- */

const toRgbArray = (color) => {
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
 * Closest color (same hue and saturation, only lightness changed) that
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

/** Distance between two colors in RGB space (0 = same). */
const colorDistance = (a, b) => {
  const [r1, g1, b1] = toRgbArray(a);
  const [r2, g2, b2] = toRgbArray(b);
  return Math.hypot(r1 - r2, g1 - g2, b1 - b2);
};

export { suggestAccessibleColor, getRGBAObject, colorDistance };

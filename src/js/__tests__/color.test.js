/**
 * Color parsing: every notation a browser can return for a computed color.
 */
const { calculateContrast, parseColor, toRgbString } = require("../ColorHelper");

const rgb = (c) => {
  const p = parseColor(c);
  return p && [p.red, p.green, p.blue];
};
const near = (a, b, tol = 2) => a.every((v, i) => Math.abs(v - b[i]) <= tol);

describe("parseColor", () => {
  test("hex, short and with alpha", () => {
    expect(rgb("#fff")).toEqual([255, 255, 255]);
    expect(rgb("#3858E9")).toEqual([56, 88, 233]);
    expect(parseColor("#00000080").opacity).toBeCloseTo(0.5, 2);
  });

  test("rgb() with commas, spaces and slash alpha", () => {
    expect(rgb("rgb(250, 250, 250)")).toEqual([250, 250, 250]);
    expect(rgb("rgb(250 250 250)")).toEqual([250, 250, 250]);
    expect(parseColor("rgba(0, 0, 0, 0)").opacity).toBe(0);
    expect(parseColor("rgb(10 20 30 / 50%)").opacity).toBeCloseTo(0.5);
  });

  test("color(srgb …) is not read as black (modern themes)", () => {
    expect(rgb("color(srgb 0.98 0.98 0.98)")).toEqual([250, 250, 250]);
    expect(parseColor("color(srgb 1 1 1 / 0)").opacity).toBe(0);
    expect(rgb("color(srgb-linear 1 1 1)")).toEqual([255, 255, 255]);
  });

  test("hsl()", () => {
    expect(rgb("hsl(0, 100%, 50%)")).toEqual([255, 0, 0]);
    expect(rgb("hsl(120deg 100% 25%)")).toEqual([0, 128, 0]);
  });

  test("oklch() and oklab()", () => {
    expect(near(rgb("oklch(1 0 0)"), [255, 255, 255])).toBe(true);
    expect(near(rgb("oklch(0 0 0)"), [0, 0, 0])).toBe(true);
    expect(near(rgb("oklch(62.8% 0.2577 29.23)"), [255, 0, 0], 3)).toBe(true);
    expect(near(rgb("oklab(0.5 0 0)"), [99, 99, 99], 3)).toBe(true);
  });

  test("lab() and lch()", () => {
    expect(near(rgb("lab(100 0 0)"), [255, 255, 255])).toBe(true);
    expect(near(rgb("lab(54.29 80.82 69.89)"), [255, 0, 0], 4)).toBe(true);
    expect(near(rgb("lch(50 0 0)"), [119, 119, 119], 3)).toBe(true);
  });

  test("transparent and unknown values", () => {
    expect(parseColor("transparent").opacity).toBe(0);
    expect(parseColor("not-a-color")).toBeNull();
  });

  test("toRgbString normalizes any notation", () => {
    expect(toRgbString("color(srgb 1 0 0)")).toBe("rgb(255,0,0)");
  });
});

describe("contrast with modern notations", () => {
  test("a faint translucent surface (#0a0a0a08) is not treated as black", () => {
    // Twenty Twenty-Five style palette: accent-5 is 3 % black over the page.
    expect(calculateContrast("#ffffff", "#0a0a0a08")).toBeLessThan(1.2);
    expect(calculateContrast("#111111", "#0a0a0a08")).toBeGreaterThan(15);
  });
  test("translucent text is blended over its background", () => {
    // #000000bf = 75 % black text on white
    const ratio = calculateContrast("#000000bf", "#ffffff");
    expect(ratio).toBeGreaterThan(9);
    expect(ratio).toBeLessThan(13);
  });
  test("light gray on a light color(srgb) background is low contrast", () => {
    expect(calculateContrast("#e0e0e0", "color(srgb 0.98 0.98 0.98)")).toBeLessThan(1.5);
  });
  test("black on oklch white is the maximum", () => {
    expect(calculateContrast("#000", "oklch(1 0 0)")).toBeCloseTo(21, 0);
  });
});

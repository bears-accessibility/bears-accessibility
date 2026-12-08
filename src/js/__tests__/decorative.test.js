/**
 * Decorative flag: core attribute (if present) is the single source of truth.
 */
let mockCoreAttributes = {};
jest.mock("@wordpress/blocks", () => ({ getBlockType: () => ({ attributes: mockCoreAttributes }) }), { virtual: true });
jest.mock("@wordpress/rich-text", () => ({ registerFormatType: () => {} }), { virtual: true });

const { isMarkedDecorative, decorativeAttributes, DECORATIVE_ATTR } = require("../core/registerExtensions");

const image = (attrs) => ({ name: "core/image", attributes: { url: "x.jpg", alt: "", ...attrs } });

describe("decorative images", () => {
  test("without a core attribute the BEARS flag counts", () => {
    mockCoreAttributes = { alt: {} };
    expect(isMarkedDecorative(image({ [DECORATIVE_ATTR]: true }))).toBe(true);
    expect(isMarkedDecorative(image({}))).toBe(false);
  });

  test("with a core attribute only the core flag counts (unticking it brings the issue back)", () => {
    mockCoreAttributes = { alt: {}, isDecorative: {} };
    expect(isMarkedDecorative(image({ [DECORATIVE_ATTR]: true, isDecorative: false }))).toBe(false);
    expect(isMarkedDecorative(image({ isDecorative: true }))).toBe(true);
  });

  test("marking and unmarking set both flags", () => {
    mockCoreAttributes = { alt: {}, isDecorative: {} };
    expect(decorativeAttributes(image({}), true)).toEqual({ alt: "", [DECORATIVE_ATTR]: true, isDecorative: true });
    expect(decorativeAttributes(image({}), false)).toEqual({ [DECORATIVE_ATTR]: false, isDecorative: false });
  });
});

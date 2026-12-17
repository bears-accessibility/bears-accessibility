jest.mock("@wordpress/api-fetch", () => jest.fn(() => Promise.resolve({})), { virtual: true });
jest.mock("@wordpress/data", () => ({ select: () => ({ getCurrentPostId: () => 0 }) }), { virtual: true });
jest.mock("@wordpress/blocks", () => ({ getBlockType: () => null }), { virtual: true });
jest.mock("@wordpress/rich-text", () => ({ registerFormatType: () => {} }), { virtual: true });

const { isReviewed, markReviewed, unmarkReviewed, reviewedRules } = require("../core/reviewed");
const { blockFingerprint, REVIEWED_ATTR } = require("../core/registerExtensions");

const block = (id, content, extra = {}) => ({ clientId: id, name: "core/paragraph", attributes: { content, ...extra } });

describe("'Not a problem' marks", () => {
  test("stored by content, not by block id; a content change brings the issue back", () => {
    markReviewed(block("a", "Roses are red"), "PossibleList");
    expect(isReviewed(block("z", "Roses are red"), "PossibleList")).toBe(true);
    expect(isReviewed(block("a", "Roses are blue"), "PossibleList")).toBe(false);
    expect(reviewedRules(block("q", "Roses are red"))).toEqual(["PossibleList"]);
    expect(unmarkReviewed(block("a", "Roses are red"), "PossibleList")).toBeNull();
    expect(isReviewed(block("a", "Roses are red"), "PossibleList")).toBe(false);
  });
  test("old 1.3.0 marks in the block are still read and can be removed", () => {
    const b = block("b", "x");
    const old = { ...b, attributes: { ...b.attributes, [REVIEWED_ATTR]: [`UnderlinedText:${blockFingerprint(b)}`] } };
    expect(isReviewed(old, "UnderlinedText")).toBe(true);
    expect(unmarkReviewed(old, "UnderlinedText")).toEqual({ [REVIEWED_ATTR]: [] });
  });
});

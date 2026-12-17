jest.mock("@wordpress/api-fetch", () => jest.fn(() => Promise.resolve({})), { virtual: true });
jest.mock("@wordpress/data", () => ({ select: () => ({ getCurrentPostId: () => 0 }) }), { virtual: true });

jest.mock("@wordpress/blocks", () => ({ getBlockType: () => null }), { virtual: true });
jest.mock("@wordpress/rich-text", () => ({ registerFormatType: () => {} }), { virtual: true });

const { postponeKey, isPostponed, postpone, resumePostponed } = require("../core/postponed");

const block = (id, content) => ({ clientId: id, name: "core/paragraph", attributes: { content } });

describe("Fix later marks", () => {
  test("key ignores the per-load block id but follows the content", () => {
    const a = { key: "PossibleList:abc", block: block("abc", "x") };
    const b = { key: "PossibleList:zzz", block: block("zzz", "x") };
    const c = { key: "PossibleList:abc", block: block("abc", "changed") };
    expect(postponeKey(a)).toBe(postponeKey(b));
    expect(postponeKey(a)).not.toBe(postponeKey(c));
  });
  test("postpone and resume", () => {
    const p = { key: "Rule:1", block: block("1", "text") };
    postpone(p);
    expect(isPostponed(p)).toBe(true);
    expect(isPostponed({ key: "Rule:9", block: block("9", "text") })).toBe(true); // same content after reload
    expect(isPostponed({ key: "Rule:1", block: block("1", "edited") })).toBe(false);
    resumePostponed(p);
    expect(isPostponed(p)).toBe(false);
  });
});

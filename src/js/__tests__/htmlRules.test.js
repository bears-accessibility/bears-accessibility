/**
 * The existing rules run on the elements of a Custom HTML block.
 */
// WordPress provides these at run time; only their presence matters here.
function mockStub() {
  return new Proxy(function stub() {}, { get: (t, k) => (k === "__esModule" ? false : k in t ? t[k] : mockStub()), apply: () => mockStub() });
}
jest.mock("@wordpress/components", () => mockStub(), { virtual: true });
jest.mock("@wordpress/block-editor", () => mockStub(), { virtual: true });
jest.mock("@wordpress/api-fetch", () => mockStub(), { virtual: true });
jest.mock("@wordpress/a11y", () => mockStub(), { virtual: true });
jest.mock("@wordpress/rich-text", () => mockStub(), { virtual: true });
jest.mock("@wordpress/blocks", () => ({ createBlock: () => ({}), getBlockType: () => ({ attributes: {} }), getBlockContent: () => "" }), { virtual: true });
jest.mock(
  "@wordpress/data",
  () => ({
    select: () => ({ getSelectedBlockClientId: () => null, getBlockRootClientId: () => "", getBlockOrder: () => [], getBlock: () => null, getPreviousBlockClientId: () => null, getNextBlockClientId: () => null }),
    useSelect: () => ({}),
    useDispatch: () => ({}),
    dispatch: () => mockStub(),
    createReduxStore: () => "store",
    register: () => {},
  }),
  { virtual: true },
);

import SearchForProblems from "../SearchForProblems";
import { readBlocks } from "../core/editorContext";

const HTML = [
  "<h2>News</h2><h5>Today</h5><h3></h3>",
  '<p>For the prices <a href="/p">click here</a>.</p>',
  '<img src="/x.jpg">',
  "<table><tbody><tr><td>Day</td><td>Time</td></tr><tr><td>Mon</td><td>9</td></tr></tbody></table>",
  '<p style="text-align: justify; font-size: 10px">Small justified text.</p>',
  '<p><a href="#">Booking</a> and <u>opening</u></p>',
  "<p>- one<br>- two<br>- three</p><p></p>",
  '<video src="/v.mp4" autoplay></video><audio src="/a.mp3"></audio>',
  '<iframe src="https://example.org"></iframe>',
].join("");

test("rules report problems inside Custom HTML without breaking on any element", () => {
  const host = { clientId: "host", name: "core/html", attributes: { content: HTML }, innerBlocks: [] };
  const editor = { getBlocks: () => [host] };
  const blocks = readBlocks(() => editor, "post");
  const found = SearchForProblems(blocks, document.body, { colors: [], fontSizes: [] }, { postType: "post" });
  const rules = new Set(found.map((p) => p.ruleId));
  for (const rule of [
    "ImgAlt",
    "LinkText",
    "HeadingSequence",
    "HeadingContent",
    "TableHeader",
    "JustifiedText",
    "LinkDestination",
    "UnderlinedText",
    "PossibleList",
    "MediaAutoplay",
    "VideoCaptions",
    "AudioTranscript",
    "EmbedTitle",
  ]) {
    expect(rules).toContain(rule);
  }
});

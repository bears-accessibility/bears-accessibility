/**
 * Unit tests for the 1.3 content checks (detection and repair).
 * Run: npm run test:unit
 */
const c = require("../core/contentChecks");

describe("PossibleList (1.3.1)", () => {
  test("lines with dashes in one paragraph", () => {
    const r = c.listInParagraph("- alma<br>- körte<br>- <strong>szilva</strong>");
    expect(r).toEqual({ intro: "", ordered: false, items: ["alma", "körte", "<strong>szilva</strong>"] });
  });
  test("numbered lines with an introduction", () => {
    const r = c.listInParagraph("Teendők:<br>1. Regisztráció<br>2. Fizetés");
    expect(r.intro).toBe("Teendők:");
    expect(r.ordered).toBe(true);
    expect(r.items).toEqual(["Regisztráció", "Fizetés"]);
  });
  test("not a list", () => {
    expect(c.listInParagraph("Egy sima mondat.")).toBeNull();
    expect(c.listInParagraph("- egyetlen tétel")).toBeNull();
    expect(c.listInParagraph("Első sor<br>Második sor")).toBeNull();
    expect(c.listMarker("A. Kovács írta")).toBeNull(); // an initial, not a list marker
    expect(c.listMarker("2026. december 16.")).toBeNull(); // a date, not "1. item"
  });
  test("run of paragraphs", () => {
    const r = c.listRun(["• Hétfő", "• Kedd", "• Szerda", "Ez már nem lista."]);
    expect(r).toEqual({ count: 3, ordered: false, items: ["Hétfő", "Kedd", "Szerda"] });
    expect(c.listRun(["• Csak egy", "Szöveg"])).toBeNull();
    expect(c.listRun(["a) első", "b) második"]).ordered).toBe(true);
  });
});

describe("UnderlinedText (1.3.1)", () => {
  test("finds underlines outside links only", () => {
    const html =
      'Ez <span style="text-decoration: underline;">fontos</span>, ez <u>is</u>, ez <a href="/x"><u>link</u></a>.';
    expect(c.findUnderlines(html)).toEqual(["fontos", "is"]);
  });
  test("removes underlines, keeps other styles and links", () => {
    const html =
      '<span style="text-decoration: underline; color: red;">a</span> <u>b</u> <a href="/x"><u>c</u></a>';
    const out = c.removeUnderlines(html);
    expect(out).toContain('<span style="color: red;">a</span>');
    expect(out).toContain(" b ");
    expect(out).toContain('<a href="/x"><u>c</u></a>');
    expect(c.findUnderlines(out)).toEqual([]);
  });
});

describe("LinkDestination (4.1.2)", () => {
  const html = '<a>nincs cím</a> <a href="#">kettőskereszt</a> <a href="#fejezet">horgony</a> <a href="javascript:void(0)">js</a> <a href="/ok">jó</a>';
  test("finds links that go nowhere", () => {
    expect(c.findDeadLinks(html)).toEqual([
      { index: 0, text: "nincs cím" },
      { index: 1, text: "kettőskereszt" },
      { index: 3, text: "js" },
    ]);
  });
  test("sets the address or removes the link", () => {
    expect(c.setLinkHref(html, 0, "https://example.com")).toContain('<a href="https://example.com">nincs cím</a>');
    const out = c.unwrapLink(html, 1);
    expect(out).toContain(" kettőskereszt ");
    expect(c.findDeadLinks(out).map((l) => l.text)).toEqual(["nincs cím", "js"]);
  });
});

describe("EmbedTitle (4.1.2)", () => {
  const html =
    '<iframe src="https://www.youtube.com/embed/x"></iframe><iframe src="https://maps.example/m" title="Térkép"></iframe><iframe src="/a" aria-label="Űrlap"></iframe>';
  test("finds iframes without a name", () => {
    expect(c.findUntitledIframes(html)).toEqual([{ index: 0, src: "https://www.youtube.com/embed/x" }]);
  });
  test("adds a title", () => {
    const out = c.setIframeTitle(html, 0, "Bemutatkozó videó");
    expect(c.findUntitledIframes(out)).toEqual([]);
    expect(out).toContain('title="Bemutatkozó videó"');
  });
});

describe("EmptyParagraph", () => {
  test("empty, spaces and line breaks only", () => {
    expect(c.isEmptyParagraphHtml("")).toBe(true);
    expect(c.isEmptyParagraphHtml("&nbsp; <br>")).toBe(true);
    expect(c.isEmptyParagraphHtml("x")).toBe(false);
    expect(c.isEmptyParagraphHtml('<img src="a.png" alt="">')).toBe(false);
  });
});

describe("JustifiedText (1.4.8)", () => {
  test("block attributes", () => {
    expect(c.isJustified({ align: "justify" })).toBe(true);
    expect(c.isJustified({ style: { typography: { textAlign: "justify" } } })).toBe(true);
    expect(c.isJustified({ className: "foo has-text-align-justify" })).toBe(true);
    expect(c.isJustified({ align: "left" })).toBe(false);
    expect(c.unjustifiedAttributes({ className: "foo has-text-align-justify", align: "justify" })).toEqual({
      align: undefined,
      className: "foo",
    });
  });
  test("inline style from pasted text", () => {
    const html = '<p style="text-align: justify; color: blue;">a</p><span style="text-align:justify">b</span>';
    expect(c.hasJustifiedHtml(html)).toBe(true);
    const out = c.unjustifyHtml(html);
    expect(c.hasJustifiedHtml(out)).toBe(false);
    expect(out).toContain('style="color: blue;"');
  });
});

describe("Media (1.2.2, 1.4.2, 2.2.2)", () => {
  test("captions track", () => {
    expect(c.hasCaptionTrack([])).toBe(false);
    expect(c.hasCaptionTrack([{ src: "a.vtt", kind: "chapters" }])).toBe(false);
    expect(c.hasCaptionTrack([{ src: "a.vtt", kind: "captions" }])).toBe(true);
    expect(c.hasCaptionTrack([{ src: "a.vtt" }])).toBe(true); // default kind is subtitles
  });
  test("autoplay with sound or without controls", () => {
    expect(c.playbackProblem("core/audio", { src: "a.mp3", autoplay: true })).toBe("sound");
    expect(c.playbackProblem("core/video", { src: "a.mp4", autoplay: true })).toBe("sound");
    expect(c.playbackProblem("core/video", { src: "a.mp4", autoplay: true, muted: true, controls: false })).toBe("motion");
    expect(c.playbackProblem("core/video", { src: "a.mp4", autoplay: true, muted: true })).toBeNull();
    expect(c.playbackProblem("core/video", { src: "a.mp4" })).toBeNull();
  });
  test("animated GIF frame count", () => {
    const frame = [0x21, 0xf9, 0x04, 0, 0, 0, 0, 0];
    expect(c.gifFrameCount(new Uint8Array([0x47, 0x49, 0x46, ...frame]))).toBe(1);
    expect(c.gifFrameCount(new Uint8Array([0x47, 0x49, 0x46, ...frame, ...frame]))).toBe(2);
    expect(c.isGifUrl("/a/b.GIF?x=1")).toBe(true);
    expect(c.isGifUrl("/a/b.png")).toBe(false);
  });
});

describe("JustifiedText: chosen alignment", () => {
  test("center or right replaces justify; left removes it", () => {
    expect(c.unjustifiedAttributes({ align: "justify" }, "center")).toEqual({ align: "center" });
    expect(c.unjustifiedAttributes({ style: { typography: { textAlign: "justify" } } }, "right")).toEqual({
      style: { typography: { textAlign: "right" } },
    });
    expect(c.unjustifiedAttributes({ align: "justify" })).toEqual({ align: undefined });
    expect(c.unjustifyHtml('<p style="text-align: justify;">a</p>', "center")).toBe('<p style="text-align: center;">a</p>');
  });
});

describe("GIF timing (2.2.2)", () => {
  const frame = (centis) => [0x21, 0xf9, 0x04, 0, centis & 0xff, centis >> 8, 0, 0];
  const loop = (n) => [0x21, 0xff, 0x0b, ..."NETSCAPE2.0".split("").map((ch) => ch.charCodeAt(0)), 0x03, 0x01, n & 0xff, n >> 8, 0];
  const gif = (...parts) => new Uint8Array([0x47, 0x49, 0x46, ...parts.flat()]);
  test("repeats forever", () => {
    const t = c.gifTiming(gif(loop(0), frame(50), frame(50)));
    expect(t.infinite).toBe(true);
    expect(t.duration).toBe(Infinity);
  });
  test("plays once (no loop extension): 2 × 1 s", () => {
    expect(c.gifTiming(gif(frame(100), frame(100))).duration).toBe(2);
  });
  test("loop count 3 plays 4 times: 4 × 2 s", () => {
    expect(c.gifTiming(gif(loop(3), frame(100), frame(100))).duration).toBe(8);
  });
  test("still image and tiny delays", () => {
    expect(c.gifTiming(gif(frame(0))).duration).toBe(0);
    expect(c.gifTiming(gif(frame(0), frame(1))).pass).toBe(0.2); // shown as 0.1 s each
  });
});

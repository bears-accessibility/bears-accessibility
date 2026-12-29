import { isLargeText } from "../core/textSize";
import { flashesPerSecond, layerFor, loopedFrames, pdfLinks, plainLetters } from "../core/checks18";
import { linkedHtml, sectionSpecs } from "../core/structureBlocks";
import { cutPoints, encodeWav, toVtt } from "../core/captions";

describe("large text for contrast", () => {
  it("starts exactly at 24px, or 14pt when bold", () => {
    expect(isLargeText(24, 400)).toBe(true);
    expect(isLargeText(23.9, 400)).toBe(false);
    expect(isLargeText(18.66, 700)).toBe(true);
    expect(isLargeText(18, 700)).toBe(false);
  });
});

describe("text on a picture", () => {
  const dark = Array(100).fill([10, 10, 10]);
  const light = Array(100).fill([250, 250, 250]);
  it("is fine when the picture already gives enough contrast", () => {
    expect(layerFor(dark, "rgb(255, 255, 255)", 4.5)?.dim ?? 0).toBeLessThanOrEqual(10);
  });
  it("asks for a stronger layer on a light picture", () => {
    expect(layerFor(light, "rgb(255, 255, 255)", 4.5).dim).toBeGreaterThan(40);
  });
});

describe("blocks from a document", () => {
  const sections = [
    { type: "heading", level: 2, text: "Menu <1>" },
    { type: "paragraph", text: "See [the site](https://example.org/a?b=1&c=2) or [bad](javascript:alert(1))." },
    { type: "list", items: ["one", "two"] },
    { type: "table", rows: [["Day", "Hours"], ["Mon", "9-17"]] },
  ];
  it("makes headings, paragraphs, lists and tables with header cells", () => {
    const specs = sectionSpecs(sections, 2);
    expect(specs.map((s) => s.name)).toEqual(["core/heading", "core/paragraph", "core/list", "core/table"]);
    expect(specs[0].attributes).toEqual({ level: 3, content: "Menu &lt;1>" });
    expect(specs[2].innerBlocks).toHaveLength(2);
    expect(specs[3].attributes.head[0].cells[0]).toMatchObject({ tag: "th", scope: "col" });
  });
  it("links only web and mail addresses", () => {
    const html = linkedHtml(sections[1].text);
    expect(html).toContain('<a href="https://example.org/a?b=1&amp;c=2">the site</a>');
    expect(html).not.toContain('href="javascript');
  });
});

describe("captions", () => {
  it("cuts long sound at a quiet point", () => {
    const rate = 100;
    const samples = new Float32Array(250 * rate).fill(0.5);
    samples.fill(0, 118 * rate, 118 * rate + 20);
    const cuts = cutPoints(samples, rate, 120);
    expect(cuts[0]).toBe(0);
    expect(cuts[cuts.length - 1]).toBe(samples.length);
    expect(cuts[1] / rate).toBeCloseTo(118, 0);
    expect(Math.max(...cuts.slice(1).map((c, i) => c - cuts[i]))).toBeLessThanOrEqual(120 * rate);
  });
  it("writes a WAV header", () => {
    const wav = encodeWav(new Float32Array([0, 1, -1]));
    expect(String.fromCharCode(...wav.slice(0, 4))).toBe("RIFF");
    expect(wav).toHaveLength(50);
  });
  it("writes WebVTT in time order", () => {
    const vtt = toVtt([
      { start: 3661.5, end: 3663, text: "b --> c" },
      { start: 0, end: 2, text: "a" },
    ]);
    expect(vtt).toBe("WEBVTT\n\n00:00:00.000 --> 00:00:02.000\na\n\n01:01:01.500 --> 01:01:03.000\nb → c\n");
  });
});

describe("small checks", () => {
  it("counts a short looping animation as flashing", () => {
    const frame = (v) => ({ lum: [v, v, v, v], duration: 0.1 });
    expect(flashesPerSecond(loopedFrames([frame(1), frame(0)], 2))).toBeGreaterThan(3);
  });
  it("turns styled Unicode letters into plain ones", () => {
    expect(plainLetters("𝗛𝗲𝗹𝗹𝗼 𝘸𝘰𝘳𝘭𝘥")).toBe("Hello world");
  });
  it("finds PDF links", () => {
    expect(pdfLinks('<a href="/a.pdf?x=1">a</a><a href="/b.html">b</a>')).toEqual(["/a.pdf?x=1"]);
  });
  it("does not count a steady animation as flashing", () => {
    expect(flashesPerSecond([{ lum: 0.2, duration: 0.5 }, { lum: 0.21, duration: 0.5 }])).toBe(0);
  });
});

describe("1.8 test feedback", () => {
  const { formattedLetters, removeLinks, sameWords, fancyWords } = require("../core/checks18");
  const { isExplained } = require("../core/checks14");

  it("keeps bold and italic when styled letters become plain ones", () => {
    expect(formattedLetters("Join our \u{1D5F4}\u{1D5FF}\u{1D5F2}\u{1D5EE}\u{1D601} party")).toBe("Join our <strong>great</strong> party");
    expect(formattedLetters("\u{1D461}\u210E\u{1D452}")).toBe("<em>the</em>");
    expect(formattedLetters("<strong>\u{1D5EE}\u{1D5EF}\u{1D5F0}</strong>")).toBe("<strong>abc</strong>");
    expect(formattedLetters("\u24D0\u24D1\u24D2")).toBe("abc");
    expect(fancyWords("\u{1D461}\u210E\u{1D452}")).toHaveLength(1);
  });
  it("removes only the chosen link and keeps its text", () => {
    expect(removeLinks('a <a href="#x">b</a> <a href="#y">c</a>', "#x")).toBe('a b <a href="#y">c</a>');
  });
  it("matches a heading to the link text", () => {
    expect(sameWords("Price list", "the price list")).toBe(true);
    expect(sameWords("Opening hours", "the price list")).toBe(false);
  });
  it("accepts a one word explanation", () => {
    expect(isExplained("EUR", "2 euro (EUR)")).toBe(true);
    expect(isExplained("EUR", "Price: 2 EUR")).toBe(false);
  });
});

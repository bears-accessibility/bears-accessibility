/**
 * 1.8.2: fixes must not lose or damage content.
 */
window.bearsAccessibility = { lang: { site: "hu-HU", post: "" }, ai: { available: true } };

const { sentenceEnds, splitSentences } = require("../core/sentences");
const { extractLinks } = require("../core/links");
const lf = require("../core/linkfix");
const { replaceLinkText, appendToLinkText } = require("../core/edit");
const { setInnerText, parseHtml, toPlainText } = require("../core/text");
const { hashLinks } = require("../core/checks18");
const { writeAttributes, readElements, refOf, spliceElements } = require("../core/htmlSource");
const { withoutReplaced } = require("../core/replaced");

const para = (content, extra = {}) => ({ clientId: "p", name: "core/paragraph", attributes: { content, ...extra }, innerBlocks: [] });
const note = (n) => `<sup data-fn="x${n}" class="fn"><a href="#x${n}" id="x${n}-link">${n}</a></sup>`;

describe("sentence ends", () => {
  const first = (text) => text.slice(0, sentenceEnds(text)[0]);
  it("keeps abbreviations, initials, dates and ordinals inside the sentence", () => {
    expect(first("Dr. Kovács várja. Jöjjön.")).toBe("Dr. Kovács várja.");
    expect(first("Ask J. Smith today. Then go.")).toBe("Ask J. Smith today.");
    expect(first("Bring e.g. a pen. Then go.")).toBe("Bring e.g. a pen.");
    expect(first("Open from 7. December onwards. Come.")).toBe("Open from 7. December onwards.");
  });
  it("ends a sentence after a year, and before a quote", () => {
    expect(first("We opened in 2026. Come and see.")).toBe("We opened in 2026.");
    expect(splitSentences("It is closed. „Come back” tomorrow.")).toHaveLength(2);
  });
});

describe("footnote numbers are not links", () => {
  const b = para(`Open on Saturday${note(1)}. See <a href="/h">here</a>.${note(2)} Bye.`);
  it("are not listed, and the sentence before them still ends", () => {
    const links = extractLinks(b);
    expect(links).toHaveLength(1);
    expect(links[0].index).toBe(1);
    const { start, end } = lf.sentenceBounds(links[0]);
    expect(links[0].before.slice(start)).toBe("See ");
    expect(links[0].after.slice(0, end)).toBe(".");
  });
  it("survive the rewrite of a sentence", () => {
    const out = lf.rewriteSentence(b, extractLinks(b)[0], "Read [[the opening hours]].").content;
    expect(out).toContain(note(1));
    expect(out).toContain(note(2));
    expect(out).toContain('Read <a href="/h">the opening hours</a>.');
  });
  it("are not broken anchors", () => {
    expect(hashLinks(b.attributes.content)).toEqual([]);
  });
});

describe("a sentence stays on its line", () => {
  const b = para('Opening hours<br>Details <a href="/d">here</a><br>Phone: 123');
  const link = extractLinks(b)[0];
  it("rewrites only the line of the link", () => {
    expect(lf.rewriteSentence(b, link, "See [[the details]]").content).toBe(
      'Opening hours<br>See <a href="/d">the details</a><br>Phone: 123',
    );
  });
  it("shows the AI where the lines end", () => {
    expect(lf.markedContext(link)).toBe("Opening hours ⏎ Details [[here]] ⏎ Phone: 123");
    expect(lf.originalSentence(link)).toBe("Details here");
  });
});

describe("rewrites that would lose text are refused", () => {
  const long = `${"word ".repeat(200)}<a href="/d">here</a>.`;
  it("when the AI could not see the whole sentence", () => {
    const b = para(long);
    expect(lf.rewriteSentence(b, extractLinks(b)[0], "See [[the details]] of all the words in this long sentence, every one of them.")).toBe(null);
  });
  it("when the new sentence is far shorter than the old one", () => {
    const b = para('All the opening hours, prices and rules of the three halls are listed <a href="/d">here</a>.');
    expect(lf.rewriteSentence(b, extractLinks(b)[0], "See [[rules]].")).toBe(null);
  });
});

describe("new link text keeps formatting and pictures", () => {
  const link = (content) => extractLinks(para(content))[0];
  it("keeps bold around the words", () => {
    const b = para('Read <a href="/a"><strong>here</strong></a> now');
    expect(replaceLinkText(b, link(b.attributes.content), "the rules").content).toBe(
      'Read <a href="/a"><strong>the rules</strong></a> now',
    );
  });
  it("names a picture link by its alt text", () => {
    const b = para('<a href="/a"><img src="x.png" alt=""></a>');
    expect(extractLinks(b)[0].imageOnly).toBe(true);
    expect(replaceLinkText(b, extractLinks(b)[0], "Home page").content).toBe('<a href="/a"><img src="x.png" alt="Home page"></a>');
  });
  it("appends inside the formatting", () => {
    const b = para('<a href="/a.pdf"><em>Report</em></a>');
    expect(appendToLinkText(b, link(b.attributes.content), " (PDF)").content).toBe('<a href="/a.pdf"><em>Report (PDF)</em></a>');
  });
  it("keeps the picture next to the words", () => {
    const body = parseHtml('<img src="i.png" alt=""> <span lang="de">alt</span> text');
    setInnerText(body, "neu");
    expect(body.innerHTML).toBe('<img src="i.png" alt=""> neu');
  });
  it("reads a line break as a space", () => {
    expect(toPlainText("one<br>two")).toBe("one two");
  });
  it("gives a fresh copy of the parsed HTML on every call", () => {
    const html = '<a href="/a">old</a>';
    setInnerText(parseHtml(html), "new");
    expect(parseHtml(html).innerHTML).toBe(html);
    expect(toPlainText(html)).toBe("old");
  });
});

describe("HTML elements keep their anchors", () => {
  const host = "p";
  const html = '<h3 id="about" class="big">About</h3>\n<p>One</p>\n<p id="two">Two</p>';
  const ref = (kind, n) => {
    const el = readElements(html).filter((e) => e.kind === kind)[n];
    return refOf(`${host}~${el.path.join(".")}`) || { path: el.path, tag: el.tag };
  };
  it("reads and writes them", () => {
    const heading = readElements(html)[0];
    expect(heading.attributes.anchor).toBe("about");
    expect(writeAttributes(html, ref("text", 0), { anchor: "new" })).toContain('<h3 id="new" class="big">About</h3>');
  });
  it("carries id and class to the replacement", () => {
    const out = spliceElements(html, [ref("text", 0)], "<p>About</p>", "replace", true);
    expect(out.startsWith('<p id="about" class="big">About</p>')).toBe(true);
  });
});

describe("Classic blocks", () => {
  const { autoplayShortcodes, withoutAutoplay, galleryIds } = require("../core/shortcodes");
  const { isEmptyParagraphHtml } = require("../core/contentChecks");
  const { expandHtmlBlock } = require("../core/htmlSource");

  it("is read element by element, with or without paragraph tags", () => {
    const content = 'Read <a href="/a">here</a> first.\n\n<img src="/x.jpg" alt="" />';
    const blocks = expandHtmlBlock({ clientId: "classic", name: "core/freeform", attributes: { content }, innerBlocks: [] });
    expect(blocks.map((b) => b.name)).toEqual(["core/paragraph", "core/image"]);
    expect(blocks[0].hostName).toBe("core/freeform");
  });
  it("does not take the editor's empty alt for a decorative mark", () => {
    const [plain] = readElements('<img src="/x.jpg" alt="">', true);
    const [marked] = readElements('<img src="/x.jpg" alt="" role="presentation">', true);
    const [html] = readElements('<img src="/x.jpg" alt="">');
    const flag = (e) => Object.entries(e.attributes).filter(([k, v]) => /decorativ/i.test(k) && v === true).length;
    expect([flag(plain), flag(marked), flag(html)]).toEqual([0, 1, 1]);
  });
  it("finds autoplay and gallery shortcodes", () => {
    const html = '[video src="a.mp4" autoplay="on"] [audio src="b.mp3" autoplay=1] [video src="c.mp4" autoplay="on" muted="true"] [audio src="d.mp3"]';
    expect(autoplayShortcodes(html)).toEqual(['[video src="a.mp4" autoplay="on"]', '[audio src="b.mp3" autoplay=1]']);
    expect(withoutAutoplay('[video src="a.mp4" autoplay="on"]')).toBe('[video src="a.mp4"]');
    expect(galleryIds('[gallery ids="3,5"] [gallery columns="2" ids="5,8"]')).toEqual([3, 5, 8]);
  });
  it("keeps the More tag out of the empty paragraphs", () => {
    expect(isEmptyParagraphHtml("<!--more-->")).toBe(false);
    expect(isEmptyParagraphHtml("&nbsp;")).toBe(true);
  });
});

describe("file names as alt text", () => {
  const { isFileNameText } = require("../core/genericWords");
  it("knows camera, phone and screenshot names", () => {
    ["PXL_20240512_101010", "20240512_101010", "WhatsApp Image 2024-05-12 at 10.10.10", "Screen Shot 2024-05-12 at 10.10.10",
      "Képernyőkép 2024-05-12 101010", "Bildschirmfoto 2024-05-12 um 10.10.10", "P1010001", "DJI_0042", "DSCN0012", "IMG_2041"]
      .forEach((name) => expect([name, isFileNameText(name)]).toEqual([name, true]));
  });
  it("keeps real descriptions", () => {
    ["Screenshot of the booking form", "Image 3 shows the pond", "2026 spring open day", "P2 parking entrance"]
      .forEach((text) => expect([text, isFileNameText(text)]).toEqual([text, false]));
  });
});

describe("File block links and signs", () => {
  const { classifyLink, extractLinks, buildLinkTextIndex } = require("../core/links");
  const file = (fileName) => ({ clientId: "f", name: "core/file", attributes: { href: "/a/rules.pdf", fileName }, innerBlocks: [] });
  const hint = (block) => {
    const [link] = extractLinks(block);
    return classifyLink(link, buildLinkTextIndex([link]))?.hint;
  };
  it("checks the file's name", () => {
    expect(hint(file("annual-report-2026"))).toBe("filename");
    expect(hint(file("rules.pdf"))).toBe("filename");
    expect(hint(file(""))).toBe("noname");
    expect(hint(file("Rules of the garden (PDF)"))).toBeUndefined();
    expect(hint(file("Rules of the garden"))).toBe("file");
  });
  it("reports texts made of signs only", () => {
    expect(hint(para('Next <a href="/2">»</a>'))).toBe("symbol");
    expect(replaceLinkText(file("x.pdf"), extractLinks(file("x.pdf"))[0], "Rules (PDF)")).toEqual({ fileName: "Rules (PDF)" });
  });
});

describe("footnotes", () => {
  const { footnotesHtml, footnotesFromHtml, readElements } = require("../core/htmlSource");
  const json = '[{"id":"a1","content":"See <a href=\\"/x\\">here</a>."},{"id":"b2","content":"Two"}]';
  it("reads each note as a paragraph and writes the changes back", () => {
    expect(readElements(footnotesHtml(json)).map((e) => e.name)).toEqual(["core/paragraph", "core/paragraph"]);
    const out = footnotesFromHtml(footnotesHtml(json).replace("here", "the library"), json);
    expect(JSON.parse(out)).toEqual([{ id: "a1", content: 'See <a href="/x">the library</a>.' }, { id: "b2", content: "Two" }]);
  });
});

describe("false alarms", () => {
  const { buildLinkTextIndex } = require("../core/links");
  const { inheritedColors } = require("../core/inheritedColors");
  const { isHiddenBlock } = require("../core/editorContext");
  const { imageRefOf } = require("../rules/image/imageContext");

  it("matches relative and absolute addresses of the same page", () => {
    const index = buildLinkTextIndex([
      { text: "Contact", href: "/contact/" },
      { text: "Contact", href: `${window.location.origin}/contact` },
      { text: "Contact", href: `https://${window.location.host}/contact/` },
    ]);
    expect(index.get("contact").size).toBe(1);
  });

  it("reports inherited colors once, where they are set", () => {
    const group = { clientId: "g", attributes: { textColor: "a" } };
    const child = { clientId: "c", attributes: {} };
    const own = { clientId: "o", attributes: { style: { color: { text: "#999" } } } };
    const parentOf = (b) => (b === group ? null : group);
    const p = (block, colors = "x", required = 4.5) => ({ block, contrast: { colors, required } });
    expect(inheritedColors([p(group), p(child), p(own)], parentOf).map((x) => x.block.clientId)).toEqual(["g", "o"]);
    // A stricter need or other colors stay.
    expect(inheritedColors([p(group, "x", 3), p(child)], parentOf)).toHaveLength(2);
    expect(inheritedColors([p(group), p(child, "y")], parentOf)).toHaveLength(2);
  });

  it("skips blocks hidden on every screen and video covers", () => {
    const hidden = (blockVisibility) => isHiddenBlock({ attributes: { metadata: { blockVisibility } } });
    expect(hidden(false)).toBe(true);
    expect(hidden({ viewport: { mobile: false, tablet: false, desktop: false } })).toBe(true);
    expect(hidden({ viewport: { mobile: false } })).toBe(false);
    expect(hidden(undefined)).toBe(false);
    expect(imageRefOf({ name: "core/cover", attributes: { url: "a.mp4", backgroundType: "video" } }).url).toBeUndefined();
  });
});

describe("AI check parts", () => {
  const { splitForCheck } = require("../audit/split");
  it("sends a long passage in parts cut between sentences", () => {
    const sentence = "The library keeps seeds of beans and tomatoes for the gardens. ";
    const text = `${sentence.repeat(40)}Bienvenue à tous les jardiniers.`;
    const parts = splitForCheck({ id: "b|content", text, hints: [{ text: "Bienvenue à tous les jardiniers", lang: "fr" }] });
    expect(parts.length).toBeGreaterThan(1);
    expect(parts.every((p) => p.text.length <= 1400 && /^b\|content#\d+$/.test(p.id))).toBe(true);
    expect(parts.map((p) => p.text).join(" ")).toBe(text.trim());
    expect(parts.map((p) => p.hints.length).reduce((a, b) => a + b)).toBe(1);
    expect(splitForCheck({ id: "x", text: "Short." })).toHaveLength(1);
  });
});

describe("short Hungarian pages and marking every text", () => {
  const { contentLanguage } = require("../core/language");
  const { settings } = require("../core/settings");
  const { markAllLanguage } = require("../core/edit");
  const site = settings.lang.site;
  beforeAll(() => { settings.lang.site = "en_US"; });
  afterAll(() => { settings.lang.site = site; });

  it("recognizes a few Hungarian words", () => {
    expect(contentLanguage("Nyitvatartás hétfőn zárva")).toBe("hu");
    expect(contentLanguage("A kert nyitva áll")).toBe("hu");
    for (const english of ["Visit our office in Győr.", "Garden in Győr", "A new office", "Győr office", "La cafetería está aquí", "Olá, estamos abertos"]) {
      expect(contentLanguage(english)).toBe("en-US");
    }
  });

  it("marks button texts and file names too", () => {
    const out = markAllLanguage(
      [
        { clientId: "b", name: "core/button", attributes: { text: "Letöltés" } },
        { clientId: "f", name: "core/file", attributes: { fileName: "Éves jelentés", href: "a.pdf" } },
      ],
      "hu",
    );
    expect(out.map((o) => Object.keys(o.attributes)[0])).toEqual(["text", "fileName"]);
  });
});

describe("cards replaced by another card", () => {
  it("leaves out the card that a more precise one replaces", () => {
    const long = { key: "ImgAltLength:a" };
    const wrong = { key: "ImgAltMismatch:a", replaces: ["ImgAltLength:a"] };
    const other = { key: "ImgAltLength:b" };
    expect(withoutReplaced([long, wrong, other])).toEqual([wrong, other]);
    expect(withoutReplaced([long, other])).toEqual([long, other]);
  });
});

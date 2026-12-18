/**
 * Unit tests for the deterministic parts (pre-filters, edits, color).
 * Run: npm run test:unit
 */
window.bearsAccessibility = { lang: { site: "hu-HU", post: "" }, ai: { available: true } };

const { classifyLink, extractLinks, buildLinkTextIndex } = require("../core/links");
const { detectLanguage, findForeignSegments, resolveLanguage } = require("../core/language");
const { replaceLinkText, wrapLanguage } = require("../core/edit");
const { setAtPath, toPlainText } = require("../core/text");
const { calculateContrast, suggestAccessibleColor } = require("../ColorHelper");
const { buildDocumentContext } = require("../core/context");
const { collectHeadingItems, collectLanguageItems, collectLinkItems } = require("../audit/collectors");

const para = (clientId, content) => ({ clientId, name: "core/paragraph", attributes: { content }, innerBlocks: [] });
const heading = (clientId, content, level = 2) => ({ clientId, name: "core/heading", attributes: { content, level }, innerBlocks: [] });

describe("R2 link pre-filter", () => {
  const blocks = [
    para("a", 'A rendelési időkért <a href="/rendeles">kattintson ide</a>.'),
    para("b", 'Letölthető <a href="/files/eves-jelentes.pdf">az éves jelentés</a>.'),
    para("c", '<a href="https://example.com/x">https://example.com/x</a>'),
    para("d", '<a href="/a">Részletek</a> és <a href="/b">Részletek</a>'),
    para("e", '<a href="/kardiologia">Kardiológiai osztály rendelési ideje</a>'),
    para("f", '<a href="/x"></a>'),
    para("g", '<a href="/y">Kapcsolat</a>'),
  ];
  const links = blocks.flatMap(extractLinks);
  const index = buildLinkTextIndex(links);
  const hint = (i) => classifyLink(links[i], index)?.hint ?? null;

  test("classifies", () => {
    expect(hint(0)).toBe("generic");
    expect(hint(1)).toBe("file");
    expect(hint(2)).toBe("url");
    expect(hint(3)).toBe("generic"); // "részletek" is in the generic list
    expect(hint(5)).toBe(null); // descriptive
    expect(hint(6)).toBe("empty");
    expect(hint(7)).toBe("short"); // uncertain → AI only
  });

  test("only candidates go to the AI batch", () => {
    const doc = buildDocumentContext(blocks);
    const { items } = collectLinkItems(doc);
    expect(items.map((i) => i.hint).sort()).toEqual(["empty", "generic", "generic", "generic", "short", "url"]);
    expect(items.find((i) => i.hint === "short").text).toBe("Kapcsolat");
  });

  test("replaceLinkText edits only the n-th link", () => {
    const block = blocks[3];
    const link = extractLinks(block)[1];
    const attrs = replaceLinkText(block, link, "B osztály részletei");
    expect(attrs.content).toBe('<a href="/a">Részletek</a> és <a href="/b">B osztály részletei</a>');
  });
});

describe("Language (step 0 and R4)", () => {
  test("stop-word detector on short Hungarian text", () => {
    expect(detectLanguage("Kattintson ide a további információkért a rendelési időről.").lang).toBe("hu");
    expect(detectLanguage("Click here to download the annual report").lang).toBe("en");
  });

  test("finds an English sentence in Hungarian text, ignores loanwords", () => {
    const text = "A konferencia mottója „The best way to predict the future is to invent it” volt. A fair play fontos.";
    const hints = findForeignSegments(text, "hu-HU");
    expect(hints).toEqual([{ text: "The best way to predict the future is to invent it", lang: "en" }]);
  });

  test("finds a foreign sentence after a colon", () => {
    const hints = findForeignSegments(
      "Német nyelvű betegeinknek: Der Patient muss nüchtern zur Blutabnahme kommen. Köszönjük.",
      "hu-HU",
    );
    expect(hints.map((h) => [h.text, h.lang])).toEqual([["Der Patient muss nüchtern zur Blutabnahme kommen.", "de"]]);
  });

  test("page language wins, mismatch is flagged", () => {
    window.bearsAccessibility.lang.site = "en-US";
    jest.resetModules();
    const { resolveLanguage: resolve } = require("../core/language");
    const r = resolve({ sampleText: "A kórház sürgősségi osztálya a nap minden órájában fogadja a betegeket, és az időpontfoglalás nem szükséges." });
    expect(r.lang).toBe("en-US");
    expect(r.confident).toBe(false);
    expect(r.warning).toBe("page:en-US|content:hu");
    window.bearsAccessibility.lang.site = "hu-HU";
  });

  test("long Hungarian text with many 'a' articles is Hungarian, not Czech", () => {
    const text = "Információk A kardiológiai szakrendelés hétfőtől péntekig 8 és 14 óra között fogadja a betegeket. Beutaló szükséges. Parkolás A vérvételhez éhgyomorra érkezzen, és hozza magával a TAJ-kártyáját és a beutalót. Kérjük, hogy a rendelésre a megadott időpont előtt tíz perccel érkezzen meg. Megközelítés A kórház a 2-es és a 12-es busszal közelíthető meg, a megálló a főbejárat előtt van. Akadálymentes bejárat Kerekesszékkel a keleti bejáraton lehet akadálymentesen bejutni.";
    const r = detectLanguage(text, { minWords: 6 });
    expect(r.lang).toBe("hu");
    expect(r.confident).toBe(true);
  });

  test("generated text follows the content language when the site language is wrong", () => {
    window.bearsAccessibility.lang.site = "en-US";
    jest.resetModules();
    const { contentLanguage } = require("../core/language");
    expect(contentLanguage("A kardiológiai rendelés idejéről kattintson ide, a parkolás a kórház mögött ingyenes.")).toBe("hu");
    expect(contentLanguage("Opening hours of the cardiology clinic are listed on this page for all patients.")).toBe("en-US");
    window.bearsAccessibility.lang.site = "hu-HU";
  });

  test("wrapLanguage marks the exact passage", () => {
    const block = para("x", "Mottó: <em>The best way to</em> predict the future.");
    const attrs = wrapLanguage(block, ["content"], "The best way to predict the future", "en");
    expect(attrs.content).toBe('Mottó: <span lang="en" class="bears-lang"><em>The best way to</em> predict the future</span>.');
    expect(wrapLanguage(block, ["content"], "not there", "en")).toBe(null);
  });

  test("candidate mode sends only blocks with hints", () => {
    const doc = buildDocumentContext([
      para("p1", "Ez egy teljesen magyar bekezdés a rendelési időkről és a parkolásról."),
      para("p2", "Az idézet: „The quick brown fox jumps over the lazy dog” a betűtípusokhoz."),
    ]);
    expect(collectLanguageItems(doc, "candidates").items.map((i) => i.id)).toEqual(["p2|content"]);
    expect(collectLanguageItems(doc, "deep").items).toHaveLength(2);
  });
});

describe("R3 outline", () => {
  test("headings + bold paragraphs, with section excerpts", () => {
    const doc = buildDocumentContext([
      heading("h1", "Információk"),
      para("p1", "A rendelés hétfőtől péntekig 8 és 16 óra között tart."),
      para("p2", "<strong>Parkolás</strong>"),
      para("p3", "A kórház mögötti parkoló ingyenes."),
    ]);
    const { items } = collectHeadingItems(doc);
    expect(items.map((i) => [i.id, i.kind])).toEqual([["h1", "heading"], ["p2", "paragraph"]]);
    expect(items[0].excerpt).toContain("hétfőtől péntekig");
  });
});

describe("helpers", () => {
  test("setAtPath is immutable", () => {
    const attrs = { body: [{ cells: [{ content: "a" }, { content: "b" }] }] };
    const out = setAtPath(attrs, ["body", 0, "cells", 1, "content"], "B");
    expect(out.body[0].cells[1].content).toBe("B");
    expect(attrs.body[0].cells[1].content).toBe("b");
  });

  test("toPlainText", () => {
    expect(toPlainText("<strong>Hello</strong>&nbsp; world")).toBe("Hello world");
  });

  test("closest compliant color", () => {
    const c = suggestAccessibleColor("#7a9cc6", "#ffffff", 4.5);
    expect(calculateContrast(c, "#ffffff")).toBeGreaterThanOrEqual(4.5);
  });
});

describe("trimQuotes", () => {
  const { trimQuotes } = require("../core/language");
  it("removes Hungarian, English and guillemet quotes around a passage", () => {
    expect(trimQuotes("„The best way to invent it”")).toBe("The best way to invent it");
    expect(trimQuotes("“Hello world”")).toBe("Hello world");
    expect(trimQuotes(" «Bonjour» ")).toBe("Bonjour");
  });
  it("keeps inner punctuation and accented letters", () => {
    expect(trimQuotes("primum non nocere")).toBe("primum non nocere");
    expect(trimQuotes("Grüß Gott, wie geht's")).toBe("Grüß Gott, wie geht's");
  });
});

describe("sortBySeverity", () => {
  const { sortBySeverity } = require("../core/settings");
  it("puts errors first and keeps document order within a severity", () => {
    const input = [
      { id: "cap1", severity: "warning" },
      { id: "head1", severity: "error" },
      { id: "lang1", severity: "suggestion" },
      { id: "cap2", severity: "warning" },
      { id: "head2", severity: "error" },
    ];
    expect(sortBySeverity(input).map((p) => p.id)).toEqual([
      "head1", "head2", "cap1", "cap2", "lang1",
    ]);
  });
});

describe("table header helpers", () => {
  const t = require("../core/table");
  const cell = (content) => ({ content, tag: "td" });
  const attrs = {
    body: [
      { cells: [cell("Cím"), cell("Veszprém")] },
      { cells: [cell("Telefon"), cell("+36 88")] },
    ],
  };

  it("detects missing headers and accepts row headers or a layout mark", () => {
    expect(t.needsHeader(attrs)).toBe(true);
    expect(t.needsHeader({ ...attrs, ...t.promoteFirstColumn(attrs) })).toBe(false);
    expect(t.needsHeader({ ...attrs, ...t.promoteFirstRow(attrs) })).toBe(false);
    expect(t.needsHeader({ ...attrs, ...t.markAsLayout(attrs) })).toBe(false);
  });

  it("does not mutate the original attributes", () => {
    const before = JSON.stringify(attrs);
    t.promoteFirstRow(attrs);
    t.promoteFirstColumn(attrs);
    expect(JSON.stringify(attrs)).toBe(before);
  });

  it("marks row headers with scope=row", () => {
    const { body } = t.promoteFirstColumn(attrs);
    expect(body[0].cells[0]).toEqual({ content: "Cím", tag: "th", scope: "row" });
    expect(body[0].cells[1].tag).toBe("td");
  });

  it("adds a header row only when every column has a name", () => {
    expect(t.addHeaderRow(attrs, ["Adat", ""])).toBeNull();
    const { head } = t.addHeaderRow(attrs, ["Adat", " Érték "]);
    expect(head[0].cells.map((c) => c.content)).toEqual(["Adat", "Érték"]);
  });

  it("keeps existing classes when marking a layout table", () => {
    expect(t.markAsLayout({ className: "is-style-stripes" }).className).toBe(
      "is-style-stripes bears-layout-table",
    );
  });

  it("preselects the option the AI verdict supports", () => {
    expect(t.recommendedOption(null)).toBe("row");
    expect(t.recommendedOption({ layout_table: true, confidence: 0.9 })).toBe("layout");
    expect(t.recommendedOption({ first_row_is_header: true, first_column_is_header: true })).toBe("row");
    expect(t.recommendedOption({ first_column_is_header: true })).toBe("column");
    expect(t.recommendedOption({})).toBe("new");
  });
});

describe("link fixes (replace vs relink)", () => {
  const { extractLinks } = require("../core/links");
  const lf = require("../core/linkfix");
  const para = (content) => ({ name: "core/paragraph", clientId: "p1", attributes: { content } });
  const linkOf = (block) => extractLinks(block)[0];

  const b1 = para('Az időpontfoglalás részleteiért <a href="/idopont">kattints ide</a>.');
  const b2 = para('Januártól változik a rendelési idő. <a href="/ido" target="_blank" rel="noopener">Bővebben</a>');

  it("records the text before and after the link", () => {
    const l = linkOf(b1);
    expect(l.before).toBe("Az időpontfoglalás részleteiért ");
    expect(l.after).toBe(".");
  });

  it("detects a replacement that repeats the sentence", () => {
    const l = linkOf(b1);
    expect(lf.repeatsSentence(l, "időpontfoglalás részleteiért")).toBe(true);
    expect(lf.repeatsSentence(l, "Időpontfoglalás részletei")).toBe(true);
    expect(lf.repeatsSentence(l, "nézd meg a foglalási oldalt")).toBe(false);
  });

  it("previews and applies relink, keeping the link attributes", () => {
    const l = linkOf(b2);
    expect(lf.previewRelink(l, "Januártól változik a rendelési idő")).toEqual({
      before: "",
      link: "Januártól változik a rendelési idő",
      after: ".",
    });
    const attrs = lf.relinkWords(b2, l, "Januártól változik a rendelési idő");
    expect(attrs.content).toBe(
      '<a href="/ido" target="_blank" rel="noopener">Januártól változik a rendelési idő</a>.',
    );
  });

  it("removes the space before punctuation when the generic link goes", () => {
    const attrs = lf.relinkWords(b1, linkOf(b1), "időpontfoglalás részleteiért");
    expect(attrs.content).toBe('Az <a href="/idopont">időpontfoglalás részleteiért</a>.');
  });

  it("does not leave a second punctuation mark after a finished sentence", () => {
    const b = para('Want to see last year\'s photos? <a href="/gallery">Click here</a>.');
    const l = linkOf(b);
    expect(lf.previewRelink(l, "last year's photos")).toEqual({ before: "Want to see ", link: "last year's photos", after: "?" });
    expect(lf.relinkWords(b, l, "last year's photos").content).toBe('Want to see <a href="/gallery">last year\'s photos</a>?');
  });

  it("refuses an anchor that is not in the sentence or is the link itself", () => {
    expect(lf.relinkWords(b1, linkOf(b1), "árlista")).toBeNull();
    expect(lf.canRelink(linkOf(b1), "kattints ide")).toBe(false);
  });

  it("keeps formatting around the anchor", () => {
    const b = para('A <strong>nyitvatartás</strong> itt: <a href="/ny">link</a>');
    const attrs = lf.relinkWords(b, linkOf(b), "nyitvatartás");
    expect(attrs.content).toBe('A <a href="/ny"><strong>nyitvatartás</strong></a> itt.');
  });
});

describe("repeatsSentence with inflected words", () => {
  const { extractLinks } = require("../core/links");
  const { repeatsSentence } = require("../core/linkfix");
  const link = extractLinks({
    name: "core/paragraph",
    clientId: "p",
    attributes: { content: 'Az időpontfoglalás részleteiért <a href="/i">kattints ide</a>.' },
  })[0];
  it("catches suffixes and compounds", () => {
    expect(repeatsSentence(link, "foglalási részletek")).toBe(true);
  });
  it("accepts a text that adds new information", () => {
    expect(repeatsSentence(link, "látogass el a foglalási oldalra")).toBe(false);
  });
});

describe("relink at the end of a sentence with a colon", () => {
  const { extractLinks } = require("../core/links");
  const lf = require("../core/linkfix");
  const block = {
    name: "core/paragraph",
    clientId: "p",
    attributes: { content: 'Az árlistát itt találod: <a href="/arak">https://example.com/arak</a>' },
  };
  const link = extractLinks(block)[0];
  it("previews and applies without a dangling colon", () => {
    expect(lf.previewRelink(link, "árlistát")).toEqual({ before: "Az ", link: "árlistát", after: " itt találod." });
    expect(lf.relinkWords(block, link, "árlistát").content).toBe('Az <a href="/arak">árlistát</a> itt találod.');
  });
});

describe("rewrite the sentence that contains the link", () => {
  const { extractLinks } = require("../core/links");
  const lf = require("../core/linkfix");
  const para = (content) => ({ name: "core/paragraph", clientId: "p", attributes: { content } });
  const REWRITE = "[[Az időpontfoglalás részletei]] a foglalási oldalon olvashatók.";

  it("replaces only that sentence and keeps the link attributes", () => {
    const b = para('Várjuk Önt. Az időpontfoglalás részleteiért <a href="/i" target="_blank">kattints ide</a>. Köszönjük!');
    const l = extractLinks(b)[0];
    expect(lf.previewRewrite(l, REWRITE)).toEqual({
      before: "Várjuk Önt. ",
      link: "Az időpontfoglalás részletei",
      after: " a foglalási oldalon olvashatók. Köszönjük!",
    });
    expect(lf.rewriteSentence(b, l, REWRITE).content).toBe(
      'Várjuk Önt. <a href="/i" target="_blank">Az időpontfoglalás részletei</a> a foglalási oldalon olvashatók. Köszönjük!',
    );
  });

  it("works when the paragraph is a single sentence", () => {
    const b = para('1. Az időpontfoglalás részleteiért <a href="/i">kattints ide</a>.');
    const l = extractLinks(b)[0];
    // "1." is a sentence end followed by a space: the numbered prefix stays.
    expect(lf.rewriteSentence(b, l, REWRITE).content).toBe(
      '1. <a href="/i">Az időpontfoglalás részletei</a> a foglalási oldalon olvashatók.',
    );
  });

  it("refuses when the sentence has other formatting", () => {
    const b = para('Az <strong>időpontfoglalás</strong> részleteiért <a href="/i">kattints ide</a>.');
    expect(lf.rewriteSentence(b, extractLinks(b)[0], REWRITE)).toBeNull();
  });

  it("rejects malformed rewrites", () => {
    expect(lf.parseRewrite("no link here")).toBeNull();
    expect(lf.parseRewrite("[[a]] and [[b]]")).toBeNull();
  });
});

describe("rewrite validation", () => {
  const { parseRewrite } = require("../core/linkfix");
  it("rejects a link boundary inside a word", () => {
    expect(parseRewrite("Az [[időpontfoglalás részletei]]ért kattints ide.")).toBeNull();
  });
  it("rejects a rewrite that keeps the old generic text", () => {
    expect(parseRewrite("Az [[időpontfoglalás részleteiért]] kattints ide.", "kattints ide")).toBeNull();
  });
  it("accepts a proper rewrite", () => {
    expect(parseRewrite("[[Az időpontfoglalás részletei]] a foglalási oldalon olvashatók.", "kattints ide")).not.toBeNull();
  });
});

describe("rewrite keeps list numbers and dates intact", () => {
  const { extractLinks } = require("../core/links");
  const lf = require("../core/linkfix");
  const para = (content) => ({ name: "core/paragraph", clientId: "p", attributes: { content } });
  const b = para('1. Az időpontfoglalás részleteiért <a href="/i">kattints ide</a>.');
  const l = extractLinks(b)[0];

  it("does not double the list number when the AI keeps it", () => {
    expect(lf.rewriteSentence(b, l, "1. Itt találod az [[időpontfoglalás részleteit]].").content).toBe(
      '1. Itt találod az <a href="/i">időpontfoglalás részleteit</a>.',
    );
  });
  it("restores the list number when the AI drops it", () => {
    expect(lf.previewRewrite(l, "Itt találod az [[időpontfoglalás részleteit]].")).toEqual({
      before: "1. Itt találod az ",
      link: "időpontfoglalás részleteit",
      after: ".",
    });
  });
  it("treats a date's period as part of the sentence", () => {
    const d = para('Január 7. hétfőtől új rend: <a href="/r">bővebben</a>.');
    expect(lf.sentenceBounds(extractLinks(d)[0]).start).toBe(0);
  });
});

describe("rewrite when the link ends the paragraph", () => {
  const { extractLinks } = require("../core/links");
  const lf = require("../core/linkfix");
  const b = {
    name: "core/paragraph",
    clientId: "p",
    attributes: { content: '4. Az árlistát itt találod: <a href="https://example.com/arak">https://example.com/arak</a>' },
  };
  it("leaves no empty link behind", () => {
    const out = lf.rewriteSentence(b, extractLinks(b)[0], "4. Itt találod [[az árlistát]].").content;
    expect(out).toBe('4. Itt találod <a href="https://example.com/arak">az árlistát</a>.');
  });
});

describe("heading verdicts survive fixes elsewhere", () => {
  const { headingHash } = require("../audit/collectors");
  const { buildDocumentContext } = require("../core/context");
  const h = { name: "core/heading", clientId: "h", attributes: { level: 2, content: "Egyéb" } };
  const p1 = { name: "core/paragraph", clientId: "p1", attributes: { content: "A parkolás ingyenes." } };
  const p2 = { name: "core/paragraph", clientId: "p2", attributes: { content: "Kérjük, hozza a beutalót." } };
  it("keeps the same key when the section below changes", () => {
    const before = headingHash(buildDocumentContext([h, p1]), h);
    const after = headingHash(buildDocumentContext([h, p1, p2]), h);
    expect(after).toBe(before);
  });
  it("changes the key when the heading text changes", () => {
    const h2 = { ...h, attributes: { ...h.attributes, content: "Parkolás" } };
    expect(headingHash(buildDocumentContext([h2]), h2)).not.toBe(headingHash(buildDocumentContext([h]), h));
  });
});

describe("meaning-check results survive a reload", () => {
  const persist = require("../audit/persist");
  const { getFreshResult, dismissKey } = require("../audit/store");

  // Session 1: a link checked, one result, one heading dismissed.
  const session1 = {
    runs: { links: { status: "done", checked: { "OLD1|content|0": "hL", "OLD2|content|0": "hOk" } } },
    results: { links: { "OLD1|content|0": { hash: "hL", verdict: "improve", suggestion: "Árak" } } },
    restored: {},
    dismissed: { [dismissKey("headings", "OLD3", "hH")]: true },
  };
  const collected1 = {
    links: { items: [{ id: "OLD1|content|0" }, { id: "OLD2|content|0" }], hashes: { "OLD1|content|0": "hL", "OLD2|content|0": "hOk" } },
    headings: { items: [{ id: "OLD3" }], hashes: { OLD3: "hH" } },
  };
  const snapshot = persist.buildSnapshot(session1, collected1);

  // Session 2: new clientIds, same content.
  const session2 = {
    runs: {},
    results: {},
    restored: persist.restoredFromCache(snapshot),
    dismissed: persist.dismissedFromCache(snapshot),
  };

  it("finds the earlier result by content hash", () => {
    expect(getFreshResult(session2, "links", "NEW1|content|0", "hL")?.suggestion).toBe("Árak");
  });
  it("remembers items that were checked and fine (no result)", () => {
    expect(persist.isChecked(session2, "links", "NEW2|content|0", "hOk")).toBe(true);
    expect(persist.isChecked(session2, "links", "NEW2|content|0", "hChanged")).toBe(false);
  });
  it("keeps dismissals although the clientId is new", () => {
    expect(session2.dismissed[dismissKey("headings", "NEW3", "hH")]).toBe(true);
  });
  it("drops what no longer exists", () => {
    const pruned = persist.buildSnapshot(session1, { links: { items: [], hashes: {} }, headings: { items: [], hashes: {} } });
    expect(pruned.audits.links.results).toEqual({});
    expect(pruned.dismissed).toEqual([]);
  });
});

// WordPress provides these at runtime (webpack externals); tests only need stand-ins.
jest.mock("@wordpress/api-fetch", () => jest.fn(() => Promise.resolve({})), { virtual: true });
jest.mock("@wordpress/data", () => ({ createReduxStore: () => ({}), register: () => {} }), { virtual: true });

describe("relink keeps bold words as the link (rewrite fallback)", () => {
  const { extractLinks } = require("../core/links");
  const lf = require("../core/linkfix");
  const b = {
    name: "core/paragraph",
    clientId: "p",
    attributes: { content: '6. A <strong>nyári nyitvatartásról</strong> <a href="https://example.com/nyar">itt</a> olvashat.' },
  };
  const l = extractLinks(b)[0];
  it("the AI rewrite cannot be applied (formatting), but the words can be linked", () => {
    const rewrite = "6. Tudjon meg többet a [[nyári nyitvatartásról]].";
    expect(lf.rewriteSentence(b, l, rewrite)).toBeNull();
    expect(lf.canRelink(l, "nyári nyitvatartásról")).toBe(true);
    expect(lf.relinkWords(b, l, "nyári nyitvatartásról").content).toBe(
      '6. A <a href="https://example.com/nyar"><strong>nyári nyitvatartásról</strong></a> olvashat.',
    );
  });
});

describe("new-tab note is written in the content language", () => {
  const { newTabNote, classifyLink, extractLinks, buildLinkTextIndex } = require("../core/links");
  it("picks the content language, falls back to English", () => {
    expect(newTabNote("hu-HU")).toBe("új lapon nyílik");
    expect(newTabNote("de")).toBe("öffnet in neuem Tab");
    expect(newTabNote("xx")).toBe("opens in a new tab");
  });
  it("recognizes the added note, so the warning goes away", () => {
    for (const text of ["online foglalás (új lapon nyílik)", "Buchung (öffnet in neuem Tab)", "Booking (opens in a new tab)"]) {
      const block = { name: "core/paragraph", clientId: "p", attributes: { content: `<a href="https://x.hu" target="_blank">${text}</a>` } };
      const links = extractLinks(block);
      expect(classifyLink(links[0], buildLinkTextIndex(links))?.hint).not.toBe("new_tab");
    }
  });
});

describe("image of text → real text blocks", () => {
  const { textBlockSpecs } = require("../rules/image/textBlocks");
  it("builds a table with header row, caption and the notes after it", () => {
    const specs = textBlockSpecs({
      title: "Nyitvatartás",
      kind: "table",
      rows: [["Nap", "Nyitvatartás"], ["Hétfő", "8:00–16:00"], ["Szombat–vasárnap", "zárva"]],
      lines: ["Ügyelet: 06 88 000 000"],
    });
    expect(specs.map((s) => s.name)).toEqual(["core/table", "core/paragraph"]);
    expect(specs[0].attributes.caption).toBe("Nyitvatartás");
    expect(specs[0].attributes.head[0].cells.map((c) => c.tag)).toEqual(["th", "th"]);
    expect(specs[0].attributes.body).toHaveLength(2);
    expect(specs[1].attributes.content).toBe("Ügyelet: 06 88 000 000");
  });
  it("builds a list with a bold title, escaping HTML", () => {
    const specs = textBlockSpecs({ title: "Hozza magával", kind: "list", rows: [], lines: ["TAJ-kártya", "<b>beutaló</b>"] });
    expect(specs[0].attributes.content).toBe("<strong>Hozza magával</strong>");
    expect(specs[1].innerBlocks.map((b) => b.attributes.content)).toEqual(["TAJ-kártya", "&lt;b>beutaló&lt;/b>"]);
  });
});

jest.mock("@wordpress/escape-html", () => ({ escapeHTML: (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;") }), { virtual: true });

describe("alt-text suggestions survive a reload", () => {
  const persist = require("../audit/persist");
  const { getImageResult } = require("../audit/store");
  it("stores suggestions of images still in the post, by image key", () => {
    const state = { runs: {}, results: { images: { k1: { role: "informative", alt: "Bejárat" }, gone: { alt: "x" } } }, restored: {}, dismissed: {} };
    const snap = persist.buildSnapshot(state, {}, ["k1"]);
    expect(Object.keys(snap.audits.images.results)).toEqual(["k1"]);
    const next = { runs: {}, results: {}, restored: persist.restoredFromCache(snap), dismissed: {} };
    expect(getImageResult(next, "k1").alt).toBe("Bejárat");
    expect(getImageResult(next, "gone")).toBeNull();
  });
});

describe("stored reasons follow the admin language", () => {
  const persist = require("../audit/persist");
  const cache = { ui: "en", audits: { links: { checked: ["h1"], results: { h1: { verdict: "fail", suggestion: "Kapcsolat", reason: "The link is empty." } } } } };
  it("keeps the reason when the admin language is the same", () => {
    expect(persist.restoredFromCache(cache, "en").links.results.h1.reason).toBe("The link is empty.");
  });
  it("drops only the reason when the admin language changed", () => {
    const r = persist.restoredFromCache(cache, "hu").links.results.h1;
    expect(r.reason).toBeUndefined();
    expect(r.suggestion).toBe("Kapcsolat");
    expect(r.verdict).toBe("fail");
  });
});

describe("generic words", () => {
  const g = require("../core/genericWords");
  it("flags whole generic alt texts in several languages", () => {
    ["Image", "kép.", " Fotó ", "IMG", "Afbeelding", "Bild"].forEach((t) => expect(g.isGenericAlt(t)).toBe(true));
  });
  it("keeps descriptive alt texts", () => {
    ["Logo of the city library", "Kép a rendelő bejáratáról"].forEach((t) => expect(g.isGenericAlt(t)).toBe(false));
  });
  it("flags catch-all headings", () => {
    ["Egyéb", "Other", "More information:", "Sonstiges", "Részletek"].forEach((t) => expect(g.isGenericHeading(t)).toBe(true));
  });
  it("keeps real headings", () => {
    ["Consultation hours", "Egyéb szolgáltatásaink", "Contact"].forEach((t) => expect(g.isGenericHeading(t)).toBe(false));
  });
});

describe("rewrite keeps inline formatting", () => {
  const { extractLinks } = require("../core/links");
  const lf = require("../core/linkfix");
  const para = (content) => ({ name: "core/paragraph", clientId: "p", attributes: { content } });
  const RW = "[[Az időpontfoglalás részletei]] a foglalási oldalon olvashatók.";
  const run = (c) => { const b = para(c); return lf.rewriteSentence(b, extractLinks(b)[0], RW)?.content ?? null; };
  it("keeps bold around the whole sentence", () => {
    expect(run('<strong>Az időpontfoglalás részleteiért <a href="/i">kattints ide</a></strong>.')).toBe(
      '<strong><a href="/i">Az időpontfoglalás részletei</a> a foglalási oldalon olvashatók.</strong>',
    );
  });
  it("keeps bold that wraps only the link on the new link", () => {
    expect(run('Az időpontfoglalás részleteiért <strong><a href="/i">kattints ide</a></strong>.')).toBe(
      '<strong><a href="/i">Az időpontfoglalás részletei</a></strong> a foglalási oldalon olvashatók.',
    );
  });
  it("keeps italic sentences between other sentences", () => {
    expect(run('Előtte. <em>Az időpontfoglalás részleteiért <a href="/i">kattints ide</a>.</em> Utána.')).toBe(
      'Előtte. <em><a href="/i">Az időpontfoglalás részletei</a> a foglalási oldalon olvashatók.</em> Utána.',
    );
  });
});

describe("legacy decorative flag migration", () => {
  const { legacyDecorativeFix } = require("../core/legacyDecorative");
  const L = "bears_accessibility_isDecorativeImage";
  test("moves the old flag to core's attribute", () => {
    expect(legacyDecorativeFix({ name: "core/image", attributes: { [L]: true, alt: "" } }, "isDecorative", L)).toEqual({
      isDecorative: true,
      [L]: false,
      alt: "",
    });
  });
  test("media-text uses mediaAlt", () => {
    expect(legacyDecorativeFix({ name: "core/media-text", attributes: { [L]: true } }, "isDecorative", L)).toEqual({
      isDecorative: true,
      [L]: false,
      mediaAlt: "",
    });
  });
  test("only drops the old flag when core already says decorative or alt exists", () => {
    expect(legacyDecorativeFix({ name: "core/image", attributes: { [L]: true, isDecorative: true } }, "isDecorative", L)).toEqual({ [L]: false });
    expect(legacyDecorativeFix({ name: "core/image", attributes: { [L]: true, alt: "Dog" } }, "isDecorative", L)).toEqual({ [L]: false });
  });
  test("nothing to do without core attribute or old flag", () => {
    expect(legacyDecorativeFix({ name: "core/image", attributes: { [L]: true } }, null, L)).toBeNull();
    expect(legacyDecorativeFix({ name: "core/image", attributes: { [L]: false } }, "isDecorative", L)).toBeNull();
  });
});

describe("countPhrase (issue position, read aloud)", () => {
  const { countPhrase } = require("../core/countPhrase");
  test("Hungarian article and suffix follow the pronunciation", () => {
    expect(countPhrase(7, "hu_HU")).toBe("a 7-ből");
    expect(countPhrase(8, "hu_HU")).toBe("a 8-ból");
    expect(countPhrase(3, "hu_HU")).toBe("a 3-ból");
    expect(countPhrase(5, "hu_HU")).toBe("az 5-ből");
    expect(countPhrase(1, "hu_HU")).toBe("az 1-ből");
    expect(countPhrase(10, "hu_HU")).toBe("a 10-ből");
    expect(countPhrase(20, "hu_HU")).toBe("a 20-ból");
    expect(countPhrase(56, "hu_HU")).toBe("az 56-ból");
    expect(countPhrase(100, "hu_HU")).toBe("a 100-ból");
  });
  test("other languages get the bare number", () => {
    expect(countPhrase(7, "en_US")).toBe("7");
    expect(countPhrase(7, "")).toBe("7");
  });
});

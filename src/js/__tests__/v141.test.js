/**
 * 1.4.1: underline replacement, longest sentence, marking a whole post's language.
 */
const { replaceUnderlines, findUnderlines } = require("../core/contentChecks");
const { longestSentence } = require("../core/readability");
const { markAllLanguage, allMarkedAs } = require("../core/edit");

describe("replaceUnderlines", () => {
  test("underline becomes bold, and no underline is left", () => {
    const out = replaceUnderlines("Children are welcome. <u>No experience is needed.</u>", "bold");
    expect(out).toBe("Children are welcome. <strong>No experience is needed.</strong>");
    expect(findUnderlines(out)).toHaveLength(0);
  });
  test("underline becomes italic", () => {
    expect(replaceUnderlines("<u>Note</u>", "italic")).toBe("<em>Note</em>");
  });
  test("already bold: only the underline goes, no double bold", () => {
    const out = replaceUnderlines("<strong><u>Note</u></strong>", "bold");
    expect(out).toBe("<strong>Note</strong>");
  });
  test("inline style underline is removed too", () => {
    const out = replaceUnderlines('<span style="text-decoration: underline; color: red;">Note</span>', "bold");
    expect(out).not.toMatch(/underline/);
    expect(out).toMatch(/<strong>Note<\/strong>/);
    expect(findUnderlines(out)).toHaveLength(0);
  });
  test("no emphasis just removes it", () => {
    expect(replaceUnderlines("<u>Note</u>", "none")).toBe("Note");
  });
});

describe("longestSentence", () => {
  test("marks split points before conjunctions", () => {
    const r = longestSentence(
      "We met on Monday. The assembly discussed the proposals at length, and the members agreed on a new fee, which every member pays within fifteen days of the notice.",
      "en",
    );
    expect(r.words).toBeGreaterThan(20);
    expect(r.points.length).toBe(2);
  });
  test("Hungarian conjunctions", () => {
    const r = longestSentence("A közgyűlés hosszan tárgyalt, és elfogadta az új díjat, amelyet minden tag tizenöt napon belül fizet meg.", "hu");
    expect(r.points.length).toBe(2);
  });
});

describe("marking a whole post's language", () => {
  const p = (id, content) => ({ clientId: id, name: "core/paragraph", attributes: { content } });
  test("wraps every text once and then counts as marked", () => {
    const blocks = [p("a", "A kert nyílt napja szombaton lesz."), p("b", ""), p("c", "Mindenkit várunk.")];
    expect(allMarkedAs(blocks, "hu")).toBe(false);
    const changes = markAllLanguage(blocks, "hu");
    expect(changes.map((x) => x.clientId)).toEqual(["a", "c"]);
    expect(changes[0].attributes.content).toBe('<span lang="hu" class="bears-lang">A kert nyílt napja szombaton lesz.</span>');
    const after = blocks.map((b) => {
      const ch = changes.find((x) => x.clientId === b.clientId);
      return ch ? { ...b, attributes: { ...b.attributes, ...ch.attributes } } : b;
    });
    expect(allMarkedAs(after, "hu")).toBe(true);
    expect(markAllLanguage(after, "hu")).toEqual([]);
  });
});

describe("checks see through a language span", () => {
  const { unwrapLang } = require("../core/text");
  const { listInParagraph } = require("../core/contentChecks");
  test("unwrapLang", () => {
    expect(unwrapLang('<span lang="en" class="bears-lang"><strong>Parking</strong></span>')).toBe("<strong>Parking</strong>");
    expect(unwrapLang("<strong>Parking</strong>")).toBe("<strong>Parking</strong>");
    expect(unwrapLang('<span lang="en">a</span> <span lang="hu">b</span>')).toBe('<span lang="en">a</span> <span lang="hu">b</span>');
  });
  test("a list inside a marked paragraph is still found", () => {
    const found = listInParagraph('<span lang="en" class="bears-lang">What to bring:<br>– gloves<br>– a cup<br>– seeds</span>');
    expect(found.items).toHaveLength(3);
    expect(found.items.join("")).not.toMatch(/span/);
  });
});

describe("text of an image: intro and outro around the list", () => {
  const { textBlockSpecs, structureLines } = require("../rules/image/textBlocks");
  const poster = {
    title: "Frühlingsfest im Gemeinschaftsgarten Riedwiesen",
    kind: "list",
    intro: ["Samstag, 18. April 2026, 14:00 – 18:00 Uhr"],
    lines: ["Pflanzentausch", "Kuchenbuffet", "Live-Musik ab 16 Uhr"],
    outro: ["Eintritt frei", "Riedweg 12, 79100 Freiburg"],
  };
  test("title, intro paragraph, list, outro paragraphs", () => {
    const specs = textBlockSpecs(poster);
    expect(specs.map((s) => s.name)).toEqual(["core/paragraph", "core/paragraph", "core/list", "core/paragraph", "core/paragraph"]);
    expect(specs[2].innerBlocks).toHaveLength(3);
    expect(specs[3].attributes.content).toBe("Eintritt frei");
  });
  test("a table keeps intro before it", () => {
    const specs = textBlockSpecs({ title: "Öffnungszeiten", kind: "table", intro: ["Ab 1. Mai"], rows: [["Tag", "Zeit"], ["Mo", "9–12"]], lines: [], outro: ["Tel. 123"] });
    expect(specs.map((s) => s.name)).toEqual(["core/paragraph", "core/table", "core/paragraph"]);
  });
  test("old results without intro/outro still work", () => {
    expect(textBlockSpecs({ title: "", kind: "list", lines: ["a", "b"] })).toHaveLength(1);
    expect(structureLines(poster)).toHaveLength(7);
  });
});

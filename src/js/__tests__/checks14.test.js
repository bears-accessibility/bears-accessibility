/**
 * Unit tests for the 1.4 detectors (no React, no WordPress packages).
 */
const c = require("../core/checks14");
const { findSensoryPhrase, findSensoryPhrases, namesTheThing } = require("../core/wordlists");
const { readability, isHardToRead, splitSentences } = require("../core/readability");
const { replaceTextOnce, isPlainHtml } = require("../core/textedit");

describe("EmptyHeaderCell (1.3.1)", () => {
  const head = (cells) => [{ cells: cells.map((content) => ({ content, tag: "th" })) }];
  test("finds empty column headers", () => {
    expect(c.emptyHeaderCells({ head: head(["Name", "", "Price"]), body: [] })).toEqual([
      { section: "head", row: 0, col: 1, kind: "column" },
    ]);
  });
  test("an empty corner above row headers is fine", () => {
    const body = [{ cells: [{ content: "Mon", tag: "th" }, { content: "8–16", tag: "td" }] }];
    expect(c.emptyHeaderCells({ head: head(["", "Hours"]), body })).toEqual([]);
  });
  test("finds empty row headers", () => {
    const body = [{ cells: [{ content: "", tag: "th" }, { content: "x", tag: "td" }] }];
    expect(c.emptyHeaderCells({ head: [], body })).toEqual([{ section: "body", row: 0, col: 0, kind: "row" }]);
  });
});

describe("PageTitle (2.4.2)", () => {
  test("generic titles in the content language and in English", () => {
    expect(c.isGenericTitle("Hello world!", "en")).toBe(true);
    expect(c.isGenericTitle("Új bejegyzés", "hu")).toBe(true);
    expect(c.isGenericTitle("Test", "hu")).toBe(true); // English list always applies
  });
  test("real titles are not generic", () => {
    expect(c.isGenericTitle("Spring Open Day 2027", "en")).toBe(false);
    expect(c.isGenericTitle("Home", "en")).toBe(false);
    expect(c.isGenericTitle("", "en")).toBe(false);
  });
});

describe("SectionHeadings (1.3.1)", () => {
  const para = (id, n, parent) => ({ clientId: id, name: "core/paragraph", text: Array(n).fill("word").join(" "), parent });
  const textOf = (b) => b.text || "";
  const parentOf = (b) => b.parent || null;
  test("a long stretch without headings", () => {
    const blocks = [1, 2, 3, 4, 5, 6].map((i) => para(`p${i}`, 70));
    const s = c.textStretches(blocks, parentOf, textOf);
    expect(s).toHaveLength(1);
    expect(s[0].words).toBe(420);
    expect(s[0].blocks[0].clientId).toBe("p1");
  });
  test("headings split the text", () => {
    const blocks = [para("a", 70), para("b", 70), para("c", 70), { clientId: "h", name: "core/heading", attributes: { level: 2 } }, para("d", 70), para("e", 70), para("f", 70)];
    expect(c.textStretches(blocks, parentOf, textOf)).toHaveLength(0);
  });
  test("short texts are fine", () => {
    expect(c.textStretches([para("a", 50), para("b", 50)], parentOf, textOf)).toHaveLength(0);
  });
});

describe("Abbreviations (3.1.4)", () => {
  test("finds unknown abbreviations, skips known ones and Roman numerals", () => {
    expect(c.abbreviationsIn("A KSH adatai szerint a PDF és a XIV. század BMI")).toEqual(["KSH", "BMI"]);
  });
  test("ignores single capitals and shouting", () => {
    expect(c.abbreviationsIn("Budapest Anna Kovács")).toEqual([]);
    expect(c.abbreviationsIn("NAGY AKCIÓ MINDEN TERMÉKRE MOST")).toEqual([]);
  });
  test("skips words in capitals for emphasis, keeps abbreviations side by side", () => {
    expect(c.abbreviationsIn("RIVERSIDE COMMUNITY GARDEN Spring Open Day")).toEqual([]);
    expect(c.abbreviationsIn("SPRING OPEN DAY is here")).toEqual([]);
    expect(c.abbreviationsIn("Come to the FREE ENTRY day")).toEqual([]);
    expect(c.abbreviationsIn("The NHS BSA form and the KSH, BMI data")).toEqual(["NHS", "BSA", "KSH", "BMI"]);
    expect(c.abbreviationsIn("The GARDEN club")).toEqual(["GARDEN"]);
  });
  test("a longer word that is also written normally is not an abbreviation", () => {
    expect(c.isOrdinaryWord("GARDEN", "Our Garden opens in May")).toBe(true);
    expect(c.isOrdinaryWord("ÉVES", "az éves jelentés")).toBe(true);
    expect(c.isOrdinaryWord("GARDEN", "GARDEN and GARDENING")).toBe(false);
    expect(c.isOrdinaryWord("WHO", "the people who come")).toBe(false);
  });
  test("explained abbreviations", () => {
    expect(c.isExplained("KSH", "A Központi Statisztikai Hivatal (KSH) szerint")).toBe(true);
    expect(c.isExplained("BMI", "A BMI (testtömegindex) érték")).toBe(true);
    expect(c.isExplained("NAV", "", '<abbr title="Nemzeti Adó- és Vámhivatal">NAV</abbr>')).toBe(true);
    expect(c.isExplained("KSH", "A KSH szerint nőtt.")).toBe(false);
  });
});

describe("SensoryInstructions (1.3.3)", () => {
  test("English", () => {
    expect(findSensoryPhrase("Click the green button to register.", "en")).toBe("the green button");
    expect(findSensoryPhrase("See the box on the right for details.", "en")).toBe("box on the right");
    expect(findSensoryPhrase("We have a green garden.", "en")).toBeNull();
    expect(findSensoryPhrase("You are on the right track.", "en")).toBeNull();
  });
  test("Hungarian", () => {
    expect(findSensoryPhrase("Kattints a zöld gombra a jelentkezéshez.", "hu")).toBe("a zöld gombra");
    expect(findSensoryPhrase("A részleteket a jobb oldali dobozban találod.", "hu")).toBe("jobb oldali");
    expect(findSensoryPhrase("A zöld kertben sétáltunk.", "hu")).toBeNull();
  });
  test("other languages are not checked", () => {
    expect(findSensoryPhrase("Cliquez sur le bouton vert.", "fr")).toBeNull();
    expect(findSensoryPhrase("Click the green button.", "es")).toBeNull();
  });
});

describe("AudioTranscript (1.2.1)", () => {
  test("audio blocks", () => {
    expect(c.isAudioBlock({ name: "core/audio", attributes: { src: "a.mp3" } })).toBe(true);
    expect(c.isAudioBlock({ name: "core/embed", attributes: { providerNameSlug: "spotify" } })).toBe(true);
    expect(c.isAudioBlock({ name: "core/embed", attributes: { providerNameSlug: "youtube" } })).toBe(false);
  });
  test("transcript words", () => {
    expect(c.mentionsTranscript("A podcast átirata itt olvasható", "hu")).toBe(true);
    expect(c.mentionsTranscript("Read the transcript", "hu")).toBe(true);
    expect(c.mentionsTranscript("Listen to our podcast", "en")).toBe(false);
  });
});

describe("ReadingLevel (3.1.5)", () => {
  test("sentences", () => {
    expect(splitSentences("One. Two words here! And three?")).toHaveLength(3);
  });
  test("plain English is fine, a heavy sentence is hard", () => {
    const easy = "We open at nine. You can bring your dog. The café sells soup and bread. Children are welcome. Tickets are free. Please bring a cup. We close at five. See you there. Ask us if you need help. It is fun.";
    expect(isHardToRead(readability(easy, "en"))).toBe(false);
    const hard =
      "Notwithstanding the aforementioned considerations regarding institutional responsibilities, the administrative committee, having deliberated extensively upon the comprehensive documentation submitted by representatives of the participating organisations, determined that the implementation of the proposed regulatory modifications necessitates additional consultation with stakeholders, independent experts and the relevant supervisory authorities before any final decision.";
    expect(isHardToRead(readability(hard, "en"))).toBe(true);
  });
  test("Hungarian uses sentence length", () => {
    const long = Array(45).fill("szó").join(" ") + ".";
    expect(isHardToRead(readability(long, "hu"))).toBe(true);
  });
});

describe("Text edits", () => {
  test("replaces inside one text node, keeps links", () => {
    expect(replaceTextOnce('A KSH <a href="/x">adatai</a>', "KSH", "Központi Statisztikai Hivatal (KSH)", { matchWord: true })).toBe(
      'A Központi Statisztikai Hivatal (KSH) <a href="/x">adatai</a>',
    );
    expect(replaceTextOnce("ASKSH", "KSH", "x", { matchWord: true })).toBeNull();
    expect(replaceTextOnce("a <b>b</b> c", "a b c", "x")).toBeNull();
  });
  test("plain html", () => {
    expect(isPlainHtml("Just text<br>more")).toBe(true);
    expect(isPlainHtml('A <a href="/">link</a>')).toBe(false);
  });
});

describe("transcriptNear (1.2.1)", () => {
  const textOf = (b) => b.text || "";
  const audio = { name: "core/audio", attributes: { src: "a.mp3" } };
  const para = (text) => ({ name: "core/paragraph", text, attributes: {}, innerBlocks: [] });
  const details = (summary, inner) => ({ name: "core/details", attributes: { summary }, innerBlocks: inner });
  test("missing, empty and written sections", () => {
    expect(c.transcriptNear([audio, para("Next topic.")], 0, textOf, "en").state).toBe("missing");
    const empty = details("Transcript", [para("")]);
    expect(c.transcriptNear([audio, empty, empty.innerBlocks[0]], 0, textOf, "en")).toEqual({ state: "empty", section: empty });
    const full = details("Átirat", [para("Ez egy hosszabb átirat, amely több mint tizenöt szóból áll, hogy a szakasz kitöltöttnek számítson a ellenőrzés szerint is.")]);
    expect(c.transcriptNear([audio, full, full.innerBlocks[0]], 0, textOf, "hu").state).toBe("ok");
  });
  test("a transcript after the next recording is not ours", () => {
    const video = { name: "core/video", attributes: { src: "v.mp4" } };
    const full = details("Transcript", [para("Words of the audio.")]);
    expect(c.transcriptNear([video, audio, full, full.innerBlocks[0]], 0, textOf, "en").state).toBe("missing");
    expect(c.transcriptNear([video, audio, full, full.innerBlocks[0]], 1, textOf, "en").state).toBe("ok");
  });
  test("caption, link and file count", () => {
    expect(c.transcriptNear([audio], 0, textOf, "en", "Full transcript below").state).toBe("ok");
    expect(c.transcriptNear([audio, para("Read the transcript")], 0, textOf, "en").state).toBe("ok");
    const file = { name: "core/file", attributes: { fileName: "Átirat: beszelgetes.pdf", href: "/x.pdf" }, innerBlocks: [] };
    expect(c.transcriptNear([audio, file], 0, textOf, "hu").state).toBe("ok");
  });
});

describe("sensory phrase with a name (1.3.3)", () => {
  test("a name next to the position or color is enough", () => {
    expect(namesTheThing("A részleteket a jobb oldali, alma feliratú gombra kattintva látod.", "hu")).toBe(true);
    expect(namesTheThing("Kattints a zöld „Jelentkezés” gombra.", "hu")).toBe(true);
    expect(namesTheThing("A részleteket a Részletek dobozban találod, jobb oldalon.", "hu")).toBe(true);
    expect(namesTheThing("Click the green Register button.", "en")).toBe(true);
    expect(namesTheThing("Click the green Sign up button to sign up.", "en")).toBe(true);
    expect(namesTheThing("Kattints a zöld Új jelentkezés gombra.", "hu")).toBe(true);
    expect(namesTheThing("See the box labeled Details on the right.", "en")).toBe(true);
  });
  test("position or color alone is not a name", () => {
    expect(namesTheThing("A részleteket a jobb oldali feliratú dobozban találod.", "hu")).toBe(false);
    expect(namesTheThing("A részleteket a jobb oldali dobozban találod.", "hu")).toBe(false);
    expect(namesTheThing("Kattints a zöld gombra.", "hu")).toBe(false);
    expect(namesTheThing("Click the green button.", "en")).toBe(false);
    expect(namesTheThing("Green button: click it.", "en")).toBe(false);
  });
  test("every phrase is found, in order", () => {
    expect(findSensoryPhrases("Kattints a zöld gombra. A részleteket a jobb oldali dobozban találod.", "hu")).toEqual(["a zöld gombra", "jobb oldali"]);
  });
});

describe("naming the thing (1.3.3)", () => {
  const { withName, sensoryThing } = require("../core/wordlists");
  test("the name goes before the noun, color and position stay", () => {
    expect(withName("Kattints a zöld gombra a jelentkezéshez.", "a zöld gombra", "Jelentkezés", "hu")).toBe("Kattints a zöld „Jelentkezés” gombra a jelentkezéshez.");
    expect(withName("A részleteket a jobb oldali dobozban találod.", "jobb oldali", "Részletek", "hu")).toBe("A részleteket a jobb oldali „Részletek” dobozban találod.");
    expect(withName("Click the green button to sign up.", "the green button", "Sign up", "en")).toBe("Click the green “Sign up” button to sign up.");
    expect(withName("You will find it in the box on the right.", "box on the right", "Details", "en")).toBe("You will find it in the “Details” box on the right.");
  });
  test("no thing named: the sentence must be rewritten", () => {
    expect(withName("A menü a jobb oldalon van.", "jobb oldalon", "Menü", "hu")).toBeNull();
    expect(sensoryThing("jobb oldalon", "hu")).toBeNull();
    expect(sensoryThing("a zöld gombra", "hu")).toBe("button");
    expect(sensoryThing("box on the right", "en")).toBe("other");
  });
  test("the result counts as named", () => {
    expect(namesTheThing(withName("Kattints a zöld gombra.", "a zöld gombra", "Jelentkezés", "hu"), "hu")).toBe(true);
    expect(namesTheThing(withName("Click the green button.", "the green button", "Go", "en"), "en")).toBe(true);
  });
});

describe("headings for long text (2.4.6)", () => {
  test("inserted headings: subheading under H1/H2, sibling under H3 and deeper", () => {
    expect(c.insertedHeadingLevel(1)).toBe(2);
    expect(c.insertedHeadingLevel(2)).toBe(3);
    expect(c.insertedHeadingLevel(3)).toBe(3);
    expect(c.insertedHeadingLevel(4)).toBe(4);
  });
  test("text inside a collapsible section does not count", () => {
    const long = "word ".repeat(80).trim();
    const p = (text, parent = null) => ({ name: "core/paragraph", attributes: {}, text, parent });
    const details = { name: "core/details", attributes: {} };
    const blocks = [p(long), p(long), p(long), p(long), ...[1, 2, 3, 4, 5].map(() => p(long, details))];
    const parentOf = (b) => b.parent || null;
    const textOf = (b) => b.text;
    const stretches = c.textStretches(blocks, parentOf, textOf);
    // 4 paragraphs (320 words) outside: below the limit; the 5 inside do not count.
    expect(stretches).toHaveLength(0);
  });
});

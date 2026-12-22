/**
 * German (1.4.1): word lists, sensory instructions and readability.
 * The corpus has sentences that must be reported and similar ones that must not.
 */
const { findSensoryPhrase, namesTheThing, withName, sensoryThing, hasLists } = require("../core/wordlists");
const { readability, isHardToRead, longestSentence } = require("../core/readability");
const c = require("../core/checks14");
const { classifyLink } = require("../core/links");

const REPORTED = [
  ["Klicke auf den grünen Button, um dich anzumelden.", "den grünen Button"],
  ["Klicken Sie auf die rote Schaltfläche.", "die rote Schaltfläche"],
  ["Drück den blauen Knopf unten.", "den blauen Knopf"],
  ["Die Details stehen im gelben Kasten.", "im gelben Kasten"],
  ["Wähle das graue Feld aus.", "das graue Feld"],
  ["Tippe auf das runde Symbol.", "das runde Symbol"],
  ["Klicke auf den eckigen Button.", "den eckigen Button"],
  ["Mehr dazu findest du auf der rechten Seite.", "auf der rechten Seite"],
  ["Die Termine stehen in der linken Spalte.", "in der linken Spalte"],
  ["Das Formular ist rechts oben.", "rechts oben"],
  ["Die Anmeldung findest du links unten.", "links unten"],
  ["Nutze den rechten Kasten für Fragen.", "den rechten Kasten"],
  ["Öffne das Menü über den linken Button.", "den linken Button"],
  ["Pflichtfelder sind rot markiert.", "rot markiert"],
  ["Neue Termine sind fett hervorgehoben.", "fett hervorgehoben"],
  ["Wichtige Hinweise sind gelb gekennzeichnet.", "gelb gekennzeichnet"],
  ["Wenn du den Piepton hörst, sprich deine Nachricht.", "Wenn du den Piepton hörst"],
  ["Klicke auf den schwarzen Pfeil.", "den schwarzen Pfeil"],
  ["Folge dem grünen Link.", "dem grünen Link"],
  ["Wähle einen roten Reiter.", "einen roten Reiter"],
  ["Klicke auf das weiße Icon.", "das weiße Icon"],
  ["Der Termin steht in der rechten Leiste.", "in der rechten Leiste"],
  ["Schau in den orangen Bereich.", "den orangen Bereich"],
  ["Drücke auf die grüne Box.", "die grüne Box"],
  ["Klicke auf den lila Button.", "den lila Button"],
];

const NOT_REPORTED = [
  "Wir haben einen grünen Garten.",
  "Das rote Auto steht vor der Tür.",
  "Die blaue Stunde ist am schönsten.",
  "Du bist auf dem richtigen Weg.",
  "Rechts vor links gilt an dieser Kreuzung.",
  "Er hat sich das Recht genommen.",
  "Die Tomaten werden rot, wenn sie reif sind.",
  "Unser Verein trifft sich jeden Montag.",
  "Bring bitte Handschuhe und eine Tasse mit.",
  "Der Garten liegt zehn Minuten vom Bahnhof entfernt.",
  "Klicke auf „Anmelden“, um dich zu registrieren.",
  "Die Kinder malen ein rotes Haus.",
  "Im Herbst färben sich die Blätter gelb.",
  "Wir pflanzen weiße Rosen.",
  "Das Fest beginnt um zehn Uhr.",
  "Links und rechts stehen Bänke.",
  "Der linke Flügel des Hauses ist neu.",
  "Die Seite wurde gestern aktualisiert.",
  "Schreib uns eine Nachricht.",
  "Ein grüner Daumen hilft beim Gärtnern.",
  "Die Ernte war dieses Jahr gut.",
  "Wir hören gern Musik im Garten.",
  "Das schwarze Brett hängt am Eingang.",
  "Der graue Himmel kündigt Regen an.",
  "Die Spalte im Zaun wurde repariert.",
];

describe("German sensory instructions (1.3.3)", () => {
  test("German has word lists", () => {
    expect(hasLists("de")).toBe(true);
    expect(hasLists("de-AT")).toBe(true);
  });
  test.each(REPORTED)("reported: %s", (sentence, phrase) => {
    const found = findSensoryPhrase(sentence, "de");
    if (phrase === null) expect(found).toBeNull();
    else expect(found).toBe(phrase);
  });
  test.each(NOT_REPORTED)("not reported: %s", (sentence) => {
    expect(findSensoryPhrase(sentence, "de")).toBeNull();
  });
  test("a sentence that names the thing is fine", () => {
    expect(namesTheThing("Klicke auf den grünen Button „Anmelden“.", "de")).toBe(true);
    expect(namesTheThing("Klicke auf den grünen Button mit der Aufschrift Anmelden.", "de")).toBe(true);
    // German capitalizes every noun: a capital word is not a name.
    expect(namesTheThing("Klicke auf den grünen Button.", "de")).toBe(false);
  });
  test("adding the name", () => {
    expect(sensoryThing("den grünen Button", "de")).toBe("button");
    expect(sensoryThing("die rote Schaltfläche", "de")).toBe("button");
    expect(sensoryThing("auf der rechten Seite", "de")).toBeNull();
    expect(withName("Klicke auf den grünen Button.", "den grünen Button", "Anmelden", "de")).toBe(
      "Klicke auf den grünen „Anmelden“-Button.",
    );
    expect(withName("Mehr findest du auf der rechten Seite.", "auf der rechten Seite", "Termine", "de")).toBeNull();
  });
});

describe("German readability (Amstad)", () => {
  test("simple German is easy", () => {
    const easy =
      "Der Garten ist am Samstag offen. Wir zeigen dir die Beete. Um zwölf gibt es Suppe. Kinder sind willkommen. Bring eine Tasse mit. Der Eintritt ist frei. Wir freuen uns auf dich. Frag uns, wenn du Hilfe brauchst. Hunde dürfen an der Leine mit. Es wird ein schöner Tag.";
    const stats = readability(easy, "de");
    expect(stats.ease).toBeGreaterThan(60);
    expect(isHardToRead(stats)).toBe(false);
  });
  test("bureaucratic German is hard", () => {
    const hard =
      "Unter Berücksichtigung der vorgenannten haushaltsrechtlichen Erwägungen hinsichtlich der langfristigen Finanzierungsverpflichtungen der Vereinigung hat die Mitgliederversammlung nach eingehender Erörterung der durch die Mitglieder eingereichten Beschlussvorlagen sowie unter Einbeziehung der in den vorangegangenen Geschäftsjahren festgestellten Kostensteigerungen beschlossen, die jährliche Parzellengebühr mit Wirkung zum nächsten Abrechnungszeitraum angemessen anzuheben.";
    const stats = readability(hard, "de");
    expect(stats.ease).toBeLessThan(30);
    expect(isHardToRead(stats)).toBe(true);
  });
  test("split points in a long German sentence", () => {
    const s = longestSentence(
      "Der Verein hat beschlossen, die Gebühr anzuheben, weil die Kosten gestiegen sind, und alle Mitglieder zahlen den neuen Betrag innerhalb von vierzehn Tagen nach der Mitteilung, die per Post verschickt wird, sodass niemand überrascht ist.",
      "de",
    );
    expect(s.points.length).toBeGreaterThan(1);
  });
});

describe("German word lists", () => {
  test("generic titles", () => {
    expect(c.isGenericTitle("Hallo Welt!", "de")).toBe(true);
    expect(c.isGenericTitle("Neuer Beitrag", "de")).toBe(true);
    expect(c.isGenericTitle("Frühlingsfest im Gemeinschaftsgarten", "de")).toBe(false);
  });
  test("generic link texts", () => {
    expect(classifyLink({ text: "hier klicken", href: "https://example.org/a" }, new Map())?.hint).toBe("generic");
    expect(classifyLink({ text: "Weiterlesen", href: "https://example.org/a" }, new Map())?.hint).toBe("generic");
  });
});

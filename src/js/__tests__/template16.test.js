jest.mock("@wordpress/data", () => ({ select: () => ({}) }), { virtual: true });

const {
  menuLinkProblems, logoAltProblem, searchButtonUnnamed, socialLinkProblem,
  menuNameProblems, partAreaProblem, hasMainTag,
} = require("../core/templateChecks");
const { readBlocks, isTemplateType } = require("../core/editorContext");
const { buildDocumentContext } = require("../core/context");

test("menu items: generic text, address, same text for different pages", () => {
  expect(
    menuLinkProblems([
      { label: "More", url: "/a" },
      { label: "www.example.org", url: "http://www.example.org" },
      { label: "News", url: "/news" },
      { label: "News", url: "/archive" },
      { label: "Contact", url: "/contact/" },
      { label: "Contact", url: "/contact" },
      { label: "", url: "/x" },
    ]),
  ).toEqual(["generic", "url", "duplicate", "duplicate", null, null, null]);
});

test("logo text", () => {
  expect(logoAltProblem({ alt: "", siteName: "City Library" })).toBeNull();
  expect(logoAltProblem({ alt: "", siteName: "" })).toBe("missing");
  expect(logoAltProblem({ alt: "Logo", siteName: "x" })).toBe("generic");
  expect(logoAltProblem({ alt: "header-logo.png", siteName: "x" })).toBe("generic");
  expect(logoAltProblem({ alt: "City Library", siteName: "x" })).toBeNull();
});

test("search button is unnamed only when its text was deleted", () => {
  expect(searchButtonUnnamed({})).toBe(false);
  expect(searchButtonUnnamed({ buttonText: "" })).toBe(true);
  expect(searchButtonUnnamed({ buttonText: "", buttonUseIcon: true })).toBe(true);
  expect(searchButtonUnnamed({ buttonText: "", buttonPosition: "no-button" })).toBe(false);
  expect(searchButtonUnnamed({ buttonText: "", buttonPosition: "button-only" })).toBe(false);
});

test("social icons", () => {
  expect(socialLinkProblem({ service: "facebook", url: "u" })).toBeNull();
  expect(socialLinkProblem({ service: "chain", url: "u" })).toBe("generic");
  expect(socialLinkProblem({ service: "chain", url: "u", label: "Our gallery" })).toBeNull();
  expect(socialLinkProblem({ service: "facebook", url: "u", label: "here" })).toBe("generic");
  expect(socialLinkProblem({ service: "chain" })).toBeNull();
});

test("menu names, header/footer element, main tag", () => {
  expect(menuNameProblems([""])).toEqual([null]);
  expect(menuNameProblems(["Main", "main", ""])).toEqual([null, "duplicate", "missing"]);
  expect(partAreaProblem({ area: "header" })).toBe(false);
  expect(partAreaProblem({ area: "header", tagName: "div" })).toBe(true);
  expect(partAreaProblem({ area: "footer", tagName: "footer" })).toBe(false);
  expect(partAreaProblem({ area: "uncategorized", tagName: "div" })).toBe(false);
  expect(hasMainTag('<main class="x">')).toBe(true);
  expect(hasMainTag("<mainly>")).toBe(false);
});

const store = (root, controlled = {}) => () => ({ getBlocks: (id) => (id ? controlled[id] || [] : root) });
const b = (clientId, name, innerBlocks = []) => ({ clientId, name, innerBlocks, attributes: {} });
const ids = (list) => list.map((x) => x.clientId);

test("template parts and menus are read in the site editor", () => {
  const select = store([b("part", "core/template-part"), b("pc", "core/post-content")], {
    part: [b("nav", "core/navigation")],
    nav: [b("link", "core/navigation-link")],
    pc: [b("x", "core/paragraph")],
  });
  expect(isTemplateType("wp_template")).toBe(true);
  expect(isTemplateType("page")).toBe(false);
  expect(ids(readBlocks(select, "wp_template"))).toEqual(["part", "nav", "link", "pc"]);
});

test("a page shown with its template: only the page content", () => {
  const select = store([b("part", "core/template-part"), b("g", "core/group", [b("pc", "core/post-content")])], {
    pc: [b("x", "core/paragraph")],
  });
  expect(ids(readBlocks(select, "page"))).toEqual(["x"]);
});

test("items of two menus stored outside their menu blocks stay apart", () => {
  const link = (id) => ({ clientId: id, name: "core/navigation-link", innerBlocks: [], attributes: {} });
  const select = store([b("m1", "core/navigation"), b("m2", "core/navigation")], { m1: [link("a")], m2: [link("c")] });
  const doc = buildDocumentContext(readBlocks(select, "wp_template"));
  expect(doc.parentOf(doc.allBlocks[1]).clientId).toBe("m1");
  expect(doc.parentOf(doc.allBlocks[3]).clientId).toBe("m2");
});

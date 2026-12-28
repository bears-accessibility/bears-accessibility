/**
 * Custom HTML as a block source: reading elements and writing fixes back.
 */
import { expandHtmlBlock, readElements, refOf, spliceElements, writeAttributes } from "../core/htmlSource";

const HTML = [
  '<h4 class="t">News</h4>',
  '<div><p>Read <a href="/a">here</a>.</p><img src="/x.jpg"><img src="/dot.png" alt=""></div>',
  "<ul><li>One</li></ul>",
  "<table><tbody><tr><td class='k'>Day</td><td>Time</td></tr><tr><td>Mon</td><td>9</td></tr></tbody></table>",
  '<video src="/v.mp4" autoplay></video>',
  '<a href="/b">click here</a>',
  '<iframe src="https://example.org"></iframe><script>var a = "<p>no</p>";</script>',
].join("");

const read = () => expandHtmlBlock({ clientId: "host", name: "core/html", attributes: { content: HTML }, innerBlocks: [] });
const byName = (name) => read().filter((b) => b.name === name);
const write = (block, attrs, html = HTML) => writeAttributes(html, refOf(block.clientId), attrs);

describe("reading", () => {
  test("elements become blocks in document order; scripts and frames are left out", () => {
    expect(readElements(HTML).map((e) => e.name)).toEqual([
      "core/heading",
      "core/paragraph",
      "core/image",
      "core/image",
      "core/list-item",
      "core/table",
      "core/video",
      "core/paragraph",
    ]);
  });

  test("a missing alt is a problem, an empty one marks the image decorative", () => {
    const [missing, empty] = byName("core/image");
    expect(missing.attributes.alt).toBe("");
    expect(Object.values(missing.attributes)).not.toContain(true);
    expect(Object.values(empty.attributes)).toContain(true);
  });

  test("the same HTML block gives the same objects", () => {
    const host = { clientId: "h2", name: "core/html", attributes: { content: HTML }, innerBlocks: [] };
    expect(expandHtmlBlock(host)).toBe(expandHtmlBlock(host));
  });
});

describe("writing back", () => {
  test("alt text, heading level and link text change only their element", () => {
    expect(write(byName("core/image")[0], { alt: "A cat" })).toContain('<img src="/x.jpg" alt="A cat">');
    expect(write(byName("core/heading")[0], { level: 2 })).toContain('<h2 class="t">News</h2>');
    const link = byName("core/paragraph")[1];
    expect(write(link, { content: '<a href="/b">Price list</a>' })).toContain('<a href="/b">Price list</a>');
  });

  test("a header row becomes a table head and keeps cell attributes", () => {
    const table = byName("core/table")[0];
    const [first, ...rest] = table.attributes.body;
    const next = write(table, {
      head: [{ cells: first.cells.map((c) => ({ ...c, tag: "th" })) }],
      body: rest,
    });
    expect(next).toContain('<thead><tr><th class="k">Day</th><th>Time</th></tr></thead>');
    expect(next).toContain("<tbody><tr><td>Mon</td><td>9</td></tr></tbody>");
  });

  test("autoplay is removed", () => {
    expect(write(byName("core/video")[0], { autoplay: false, controls: true })).toContain('<video src="/v.mp4" controls="">');
  });

  test("nothing changes when the element is no longer there", () => {
    const heading = byName("core/heading")[0];
    expect(write(heading, { level: 2 }, "<p>Other</p>")).toBe("<p>Other</p>");
  });

  test("elements are inserted, replaced and removed", () => {
    const ref = (name) => refOf(byName(name)[0].clientId);
    expect(spliceElements(HTML, [ref("core/image")], "<p>Below</p>", "after")).toContain('<img src="/x.jpg"><p>Below</p>');
    expect(spliceElements(HTML, [ref("core/heading")], "<p>News</p>")).toMatch(/^<p>News<\/p><div>/);
    expect(spliceElements(HTML, [ref("core/heading")], "")).toMatch(/^<div>/);
  });
});

test("elements keep their ids when others are removed, added or changed", () => {
  const host = (content) => ({ clientId: "ids", name: "core/html", attributes: { content }, innerBlocks: [] });
  const ids = (content) => expandHtmlBlock(host(content)).map((b) => b.clientId);
  const [h2, h3, p1, p2] = ids("<h2>A</h2><h3></h3><p>one</p><p>two</p>");
  expect(ids("<h2>A</h2><p>one</p><p>two</p>")).toEqual([h2, p1, p2]);
  const [first, added, ...rest] = ids("<h2>A</h2><ul><li>new</li></ul><p>one</p><p>two!</p>");
  expect([first, ...rest]).toEqual([h2, p1, p2]);
  expect([h2, h3, p1, p2]).not.toContain(added);
});

test("justification by class is read and removed", () => {
  const html = '<p class="has-text-align-justify">Some text</p>';
  const [el] = readElements(html);
  expect(el.attributes.style.typography.textAlign).toBe("justify");
  const ref = { path: el.path, tag: el.tag, kind: el.kind };
  expect(writeAttributes(html, ref, { style: { typography: { textAlign: "left" } } })).toBe(
    '<p style="text-align: left;">Some text</p>',
  );
});

test("changing one style leaves the other declarations as typed", () => {
  const html = '<p style="color: #111; background: url(&quot;a;b.png&quot;); text-align: justify">Some text</p>';
  const [el] = readElements(html);
  const ref = { path: el.path, tag: el.tag, kind: el.kind };
  expect(writeAttributes(html, ref, { style: { typography: {} } })).toBe(
    '<p style="color: #111; background: url(&quot;a;b.png&quot;);">Some text</p>',
  );
});

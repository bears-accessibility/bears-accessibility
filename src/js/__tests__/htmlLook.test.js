/**
 * Empty paragraphs, text look and buttons of Custom HTML elements.
 */
const mockHost = { clientId: "host", name: "core/html", attributes: { content: "" } };
jest.mock("@wordpress/data", () => ({ select: () => ({ getBlock: () => mockHost }) }), { virtual: true });

import { expandHtmlBlock, readElements, refOf, writeAttributes } from "../core/htmlSource";
import { measureHtmlElement } from "../core/htmlMeasure";

const HTML =
  '<p></p><p>&nbsp;</p><div style="background-color: #000000"><p style="color:#222222; font-size: 10px" onclick="x()">Dark</p></div>' +
  '<p><a class="wp-block-button__link" style="background-color:#eeeeee;color:#111111" href="/a">Go</a></p>';

const blocks = () => {
  mockHost.attributes = { content: HTML };
  document.body.innerHTML = '<div><div data-block="host"></div></div>';
  return expandHtmlBlock({ ...mockHost });
};

test("empty paragraphs are read", () => {
  expect(readElements("<p></p><p><br></p><p>&nbsp;</p><div></div>").map((e) => e.name)).toEqual(Array(3).fill("core/paragraph"));
});

test("color, background and size are measured next to the block and cleaned up", () => {
  const dark = blocks()[2];
  const look = measureHtmlElement(dark, document.body);
  expect(look).toMatchObject({ text: "Dark", color: "rgb(34, 34, 34)", background: "rgb(0,0,0)", fontSize: 10, ownSize: true });
  expect(document.body.innerHTML).toBe('<div><div data-block="host"></div></div>');
});

test("button-like links are measured", () => {
  const [button] = measureHtmlElement(blocks()[3], document.body).buttons;
  expect(button).toMatchObject({ label: "Go", visibleFill: true, text: "rgb(17, 17, 17)" });
});

test("look fixes change only what they are about", () => {
  const list = blocks();
  const colored = writeAttributes(HTML, refOf(list[2].clientId), { htmlColor: "#ffffff" });
  expect(colored).toContain('style="font-size: 10px; color: #ffffff;"');
  const sized = writeAttributes(HTML, refOf(list[2].clientId), { htmlFontSize: "16px" });
  expect(sized).toContain('style="color:#222222; font-size: 16px;"'.replace("color:#222222; ", "color:#222222; "));
  const button = writeAttributes(HTML, refOf(list[3].clientId), { htmlButton: { index: 0, background: "#333333", color: "#ffffff" } });
  expect(button).toContain("background-color: #333333");
});

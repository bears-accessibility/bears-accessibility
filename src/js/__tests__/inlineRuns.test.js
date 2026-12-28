/** Single words with a look of their own. */
import { measureRun, restyleRun, styledRuns } from "../core/inlineRuns";
import { setStyle } from "../core/htmlSource";

const el = (html) => {
  document.body.innerHTML = `<p style="color:#000000">${html}</p>`;
  return document.body.firstChild;
};

test("only inline elements with a look of their own are runs", () => {
  const p = el('a <span style="color:#ccc">pale</span> <strong>bold</strong> <mark class="has-inline-color">hi</mark> <span style="color:red"> </span>');
  expect(styledRuns(p).map((r) => r.textContent)).toEqual(["pale", "hi"]);
});

test("a run is measured next to the whole text", () => {
  const p = el('a <span style="color:#cccccc;font-size:9px">pale</span>');
  const run = measureRun(styledRuns(p)[0], p, 0);
  expect(run).toMatchObject({ text: "pale", color: "rgb(204, 204, 204)", fontSize: 9, ownSize: true });
  expect(run.base.color).toBe("rgb(0, 0, 0)");
});

test("restyling drops the preset classes that would win", () => {
  const p = el('<mark class="has-inline-color has-accent-color has-small-font-size">x</mark>');
  restyleRun(p.firstChild, { color: "#333333", fontSize: "16px" }, setStyle);
  expect(p.innerHTML).toBe('<mark class="has-inline-color" style="color: #333333; font-size: 16px;">x</mark>');
});

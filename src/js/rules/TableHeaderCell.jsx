/**
 * 1.4 – Empty table header cell (WCAG 1.3.1, A).
 *
 * A header cell (<th>) without text gives the cells of its column (or row)
 * no name: a screen reader announces the data without saying what it is.
 * The top-left corner may stay empty when the table also has row headers
 * (it labels nothing). AI: proposes header texts from the column values.
 */
import { useState } from "@wordpress/element";
import { __, _n, sprintf } from "@wordpress/i18n";
import { TextControl } from "@wordpress/components";
import { useDispatch } from "@wordpress/data";
import { escapeHTML } from "@wordpress/escape-html";
import HighlightBlock from "../HighlightBlock";
import ApplyButton from "../ApplyButton";
import AiButton from "../ai/AiButton";
import AiStatus from "../ai/AiStatus";
import { useAiTask } from "../ai/useAiTask";
import { contentLanguage } from "../core/language";
import { isAiAvailable, SEVERITY, settings } from "../core/settings";
import { toPlainText, truncate } from "../core/text";
import { bodyRows, emptyHeaderCells } from "../core/checks14";

/** A few values of the column (or row) a header cell labels. */
const samplesFor = (attrs, cell) => {
  if (cell.kind === "column") {
    return bodyRows(attrs)
      .map((row) => toPlainText(row.cells?.[cell.col]?.content))
      .filter(Boolean)
      .slice(0, 4);
  }
  return (bodyRows(attrs)[cell.row]?.cells || [])
    .slice(1)
    .map((c) => toPlainText(c.content))
    .filter(Boolean)
    .slice(0, 4);
};

const cellLabel = (cell) =>
  cell.kind === "column"
    ? sprintf(/* translators: %d: column number */ __("Type a header for column %d:", "bears-accessibility"), cell.col + 1)
    : sprintf(/* translators: %d: row number */ __("Type a header for row %d:", "bears-accessibility"), cell.row + 1);

/** 2, 3, 4, 6 → ["2–4", "6"] */
const ranges = (numbers) => {
  const out = [];
  [...new Set(numbers)].sort((a, b) => a - b).forEach((n) => {
    const last = out[out.length - 1];
    if (last && n === last[1] + 1) last[1] = n;
    else out.push([n, n]);
  });
  return out.map(([a, b]) => (a === b ? String(a) : `${a}–${b}`));
};

/** "2–4, 6 and 8" in English; Hungarian puts a dot after every ordinal: "2–4., 6. és 8". */
const joinNumbers = (parts) => {
  const hu = /^hu/i.test(settings.lang.ui || "");
  const items = hu ? parts.map((p, i) => (i < parts.length - 1 ? `${p}.` : p)) : parts;
  if (items.length < 2) return items.join("");
  /* translators: joins the last two items of a list, e.g. "2, 4 and 6" */
  return `${items.slice(0, -1).join(", ")} ${__("and", "bears-accessibility")} ${items[items.length - 1]}`;
};

/** Where the empty header cells are, short: "columns 2–6", "row 1; columns 2 and 4", "5 cells: …". */
const cellList = (cells) => {
  const cols = ranges(cells.filter((c) => c.kind === "column").map((c) => c.col + 1));
  const rows = ranges(cells.filter((c) => c.kind !== "column").map((c) => c.row + 1));
  const part = (list, one, many) =>
    list.length === 1 && !list[0].includes("–")
      ? sprintf(one, list[0])
      : sprintf(many, joinNumbers(list));
  const text = [
    rows.length
      ? part(rows, /* translators: %s: row number */ __("row %s", "bears-accessibility"), /* translators: %s: row numbers, e.g. "1–3" */ __("rows %s", "bears-accessibility"))
      : "",
    cols.length
      ? part(cols, /* translators: %s: column number */ __("column %s", "bears-accessibility"), /* translators: %s: column numbers, e.g. "2–4 and 6" */ __("columns %s", "bears-accessibility"))
      : "",
  ]
    .filter(Boolean)
    .join("; ");
  return cells.length > 3
    ? sprintf(/* translators: 1: number of cells, 2: where they are */ _n("%1$d cell: %2$s", "%1$d cells: %2$s", cells.length, "bears-accessibility"), cells.length, text)
    : text;
};

const FixComponent = ({ block, iframeBody, cells, ctx }) => {
  const attrs = block.attributes;
  const [texts, setTexts] = useState(cells.map(() => ""));
  const { updateBlockAttributes } = useDispatch("core/block-editor");
  const ai = useAiTask("header-cells");

  const suggest = async (force = false) => {
    const result = await ai.run(
      {
        lang: contentLanguage(ctx.doc.docText(1000)),
        heading: ctx.doc.nearestHeading(block),
        headers: (attrs.head?.[0]?.cells || []).map((c) => toPlainText(c.content)),
        cells: cells.map((cell, i) => ({ id: i, kind: cell.kind, samples: samplesFor(attrs, cell) })),
      },
      { force },
    );
    if (result?.labels) {
      setTexts(cells.map((_, i) => result.labels.find((l) => l.id === i)?.label || texts[i] || ""));
    }
  };

  const apply = () => {
    const next = { head: [...(attrs.head || [])], body: [...(attrs.body || [])] };
    cells.forEach((cell, i) => {
      const rows = next[cell.section];
      const row = { ...rows[cell.row], cells: [...rows[cell.row].cells] };
      row.cells[cell.col] = { ...row.cells[cell.col], content: escapeHTML(texts[i].trim()) };
      rows[cell.row] = row;
    });
    updateBlockAttributes(block.clientId, next);
    HighlightBlock(block, iframeBody, false);
  };

  return (
    <div>
      {isAiAvailable() && (
        <AiButton describe={__("AI suggests headers based on the values in each column.", "bears-accessibility")} ready={__("Review or edit the suggested headers before applying them.", "bears-accessibility")} onClick={() => suggest(!!ai.result)} busy={ai.status === "loading"} done={!!ai.result}>
          {__("Suggest headers with AI", "bears-accessibility")}
        </AiButton>
      )}
      <AiStatus loadingText={__("Reading the column values and writing headers…", "bears-accessibility")} {...ai} onRetry={() => suggest(true)} />
      {cells.map((cell, i) => {
        const samples = samplesFor(attrs, cell);
        return (
          <TextControl
            key={`${cell.section}-${cell.row}-${cell.col}`}
            label={cellLabel(cell)}
            help={
              samples.length
                ? sprintf(
                    /* translators: %s: a few values from the table */
                    __("What do these values have in common? %s", "bears-accessibility"),
                    truncate(samples.join(", "), 80),
                  )
                : undefined
            }
            value={texts[i]}
            onChange={(v) => setTexts(texts.map((t, j) => (j === i ? v : t)))}
          />
        );
      })}
      <ApplyButton
        onClick={apply}
        disabled={texts.some((t) => !t.trim())}
        hint={__("Write a header for every empty cell first.", "bears-accessibility")}
      />
    </div>
  );
};

const EmptyHeaderCell = (block, iframeBody, ctx) => {
  if (block.name !== "core/table") return null;
  const cells = emptyHeaderCells(block.attributes);
  if (!cells.length) return null;
  return {
    severity: SEVERITY.ERROR,
    what: "",
    facts: [[_n("Empty header cell", "Empty header cells", cells.length, "bears-accessibility"), cellList(cells)]],
    why: __(
      "A header cell names the data in its column or row. When it is empty, screen readers read the values without saying what they are.",
      "bears-accessibility",
    ),
    fixComponent: <FixComponent block={block} iframeBody={iframeBody} cells={cells} ctx={ctx} />,
    block,
  };
};
EmptyHeaderCell.usesContext = true;

export default EmptyHeaderCell;

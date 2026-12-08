/**
 * Pure helpers for core/table header semantics (R5, WCAG 1.3.1).
 *
 * A table has valid header semantics when it has a header row (thead) OR
 * every body row starts with a row header (<th scope="row">). A table the
 * editor marked as a layout table needs no header at all.
 */
import { toPlainText } from "./text";

/** Class added to a table the editor confirmed is only used for layout. */
export const LAYOUT_CLASS = "bears-layout-table";

const bodyRows = (attributes) => attributes?.body || [];

export const hasHeaderRow = (attributes) => (attributes?.head || []).length > 0;

export const hasRowHeaders = (attributes) => {
  const rows = bodyRows(attributes);
  return rows.length > 0 && rows.every((row) => row.cells?.[0]?.tag === "th");
};

export const isMarkedLayout = (attributes) =>
  (attributes?.className || "").split(/\s+/).includes(LAYOUT_CLASS);

export const needsHeader = (attributes) =>
  !hasHeaderRow(attributes) && !hasRowHeaders(attributes) && !isMarkedLayout(attributes);

export const columnCount = (attributes) =>
  Math.max(0, ...bodyRows(attributes).map((row) => (row.cells || []).length));

/** Plain-text preview of the first row / first column, for option labels. */
export const firstRowText = (attributes, max = 3) =>
  (bodyRows(attributes)[0]?.cells || []).slice(0, max).map((c) => toPlainText(c.content));

export const firstColumnText = (attributes, max = 3) =>
  bodyRows(attributes)
    .slice(0, max)
    .map((row) => toPlainText(row.cells?.[0]?.content));

/* ---------- transforms: return new attributes, never mutate ---------- */

/** Option A: the first body row becomes the header row. */
export const promoteFirstRow = (attributes) => {
  const [first, ...rest] = bodyRows(attributes);
  if (!first) return null;
  return {
    head: [{ cells: first.cells.map((cell) => ({ ...cell, tag: "th", scope: "col" })) }],
    body: rest,
  };
};

/** Option B: the first cell of every body row becomes a row header. */
export const promoteFirstColumn = (attributes) => {
  const rows = bodyRows(attributes);
  if (!rows.length) return null;
  return {
    body: rows.map((row) => ({
      ...row,
      cells: (row.cells || []).map((cell, i) => (i === 0 ? { ...cell, tag: "th", scope: "row" } : cell)),
    })),
  };
};

/** Option C: insert a new header row with the given labels. */
export const addHeaderRow = (attributes, labels) => {
  const count = columnCount(attributes);
  if (!count || labels.length < count || labels.slice(0, count).some((l) => !l.trim())) return null;
  return {
    head: [
      {
        cells: labels.slice(0, count).map((label) => ({ content: label.trim(), tag: "th", scope: "col" })),
      },
    ],
  };
};

/** Option D: the editor confirms it is a layout table. */
export const markAsLayout = (attributes) => ({
  className: [(attributes?.className || "").trim(), LAYOUT_CLASS].filter(Boolean).join(" "),
});

/**
 * Which option to preselect, from the AI verdict (or null without AI).
 * Returns "row" | "column" | "new" | "layout".
 */
export const recommendedOption = (verdict) => {
  if (!verdict) return "row";
  if (verdict.layout_table && verdict.confidence >= 0.7) return "layout";
  if (verdict.first_row_is_header) return "row";
  if (verdict.first_column_is_header) return "column";
  return "new";
};

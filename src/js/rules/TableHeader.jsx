/**
 * R5 – Table header semantics (WCAG 1.3.1).
 *
 * The structure check (no AI) only knows that the table has no header.
 * WHICH header is right depends on the content, so the fix offers the four
 * possible repairs and preselects the one the AI verdict supports:
 *   row    – the first row holds column labels       → becomes <thead>
 *   column – the first column holds row labels       → becomes <th scope="row">
 *   new    – the first row is data                   → insert a new header row
 *   layout – the table is only used for layout       → mark it, no header needed
 */
import { useState } from "@wordpress/element";
import { __, sprintf } from "@wordpress/i18n";
import { quote } from "../core/text";
import { TextControl } from "@wordpress/components";
import HighlightBlock from "../HighlightBlock";
import ApplyButton from "../ApplyButton";
import WayButtons from "../WayButtons";
import { getFreshResult } from "../audit/store";
import { tableHash } from "../audit/collectors";
import { SEVERITY } from "../core/settings";
import {
  addHeaderRow,
  columnCount,
  firstColumnText,
  firstRowText,
  markAsLayout,
  needsHeader,
  promoteFirstColumn,
  promoteFirstRow,
  recommendedOption,
} from "../core/table";
import { useBlockActions } from "../core/blockActions";

const preview = (texts) => quote(`${texts.filter(Boolean).join(", ")}…`);

const FixComponent = ({ block, iframeBody, verdict }) => {
  const { updateBlockAttributes } = useBlockActions();
  const attrs = block.attributes;
  const recommended = recommendedOption(verdict);
  const [option, setOption] = useState(recommended);
  const count = columnCount(attrs);
  const [labels, setLabels] = useState(() =>
    Array.from({ length: count }, (_, i) => verdict?.column_labels?.[i] || ""),
  );

  const mark = (value, label) =>
    verdict && value === recommended
      ? sprintf(/* translators: %s: option label */ __("%s (recommended by AI)", "bears-accessibility"), label)
      : label;

  const options = [
    {
      value: "row",
      label: mark(
        "row",
        sprintf(
          /* translators: %s: first cells of the row, e.g. „Day, Time…” */
          __("The first row is the header: %s", "bears-accessibility"),
          preview(firstRowText(attrs)),
        ),
      ),
    },
    {
      value: "column",
      label: mark(
        "column",
        sprintf(
          /* translators: %s: first cells of the column, e.g. „Address, Phone…” */
          __("The first column labels the rows: %s", "bears-accessibility"),
          preview(firstColumnText(attrs)),
        ),
      ),
    },
    { value: "new", label: mark("new", __("Add a new header row", "bears-accessibility")) },
    {
      value: "layout",
      label: mark("layout", __("Layout only, not a data table (no header needed)", "bears-accessibility")),
    },
  ];

  const apply = () => {
    const changes = {
      row: () => promoteFirstRow(attrs),
      column: () => promoteFirstColumn(attrs),
      new: () => addHeaderRow(attrs, labels),
      layout: () => markAsLayout(attrs),
    }[option]();
    if (!changes) return false;
    updateBlockAttributes(block.clientId, changes);
    HighlightBlock(block, iframeBody, false);
  };

  const labelsMissing = option === "new" && labels.some((l) => !l.trim());

  return (
    <div className="bears-table-fix">
      {verdict?.reason && <p className="bears-ai-reason">{verdict.reason}</p>}
      <p className="bears-way-current" tabIndex={-1}>
        {options.find((o) => o.value === option)?.label}
      </p>
      {option === "new" && (
        <div className="bears-table-fix__labels">
          {labels.map((value, i) => (
            <TextControl
              key={i}
              __nextHasNoMarginBottom
              label={sprintf(/* translators: %d: column number */ __("Column %d", "bears-accessibility"), i + 1)}
              value={value}
              onChange={(next) => setLabels(labels.map((l, j) => (j === i ? next : l)))}
            />
          ))}
        </div>
      )}
      <ApplyButton
        label={
          {
            row: __("Make the first row the header", "bears-accessibility"),
            column: __("Make the first column the header", "bears-accessibility"),
            new: __("Add the header row", "bears-accessibility"),
            layout: __("Mark as a layout table", "bears-accessibility"),
          }[option]
        }
        onClick={apply}
        disabled={labelsMissing}
        hint={__("Give every column a name first.", "bears-accessibility")}
      />
      <WayButtons
        ways={[
          { value: "row", label: __("The first row is the header", "bears-accessibility") },
          { value: "column", label: __("The first column is the header", "bears-accessibility") },
          { value: "new", label: __("Add a new header row", "bears-accessibility") },
          { value: "layout", label: __("Layout table, not data", "bears-accessibility") },
        ]}
        current={option}
        onChange={setOption}
      />
    </div>
  );
};

const TableHeader = (block, iframeBody, ctx) => {
  if (block.name !== "core/table" || !needsHeader(block.attributes)) {
    return null;
  }

  const verdict = getFreshResult(ctx.audit, "tables", block.clientId, tableHash(block));
  const layout = verdict?.layout_table && verdict.confidence >= 0.7;

  return {
    aiAdvice: !!layout,
    // A layout table needs no header – do not block saving for it.
    severity: layout ? SEVERITY.WARNING : SEVERITY.ERROR,
    what: __("Tables should include at least one header.", "bears-accessibility"),
    why: __(
      "Screen readers cannot interpret tables without the proper structure. Table headers provide direction and overview of the content.",
      "bears-accessibility",
    ),
    fixComponent: (
      // key: remount when the AI verdict arrives, so the recommendation is preselected.
      <FixComponent key={verdict ? "ai" : "plain"} block={block} iframeBody={iframeBody} verdict={verdict} />
    ),
    block,
  };
};

export default TableHeader;

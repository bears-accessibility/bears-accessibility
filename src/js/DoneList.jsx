/**
 * "Done (N)" – bottom of the panel. One list for everything the editor has
 * dealt with, so there are only two questions: what is left (the cards and
 * "More to do") and what is done (this list).
 *
 *   ✓ Fixed                        – fixed in this session (BEARS or by hand)
 *   ⊖ Marked as not a problem      – "This is not a problem here", with Restore
 */
import { __, sprintf } from "@wordpress/i18n";
import { Button } from "@wordpress/components";
import { useDispatch } from "@wordpress/data";
import { speak } from "@wordpress/a11y";
import { STORE, TITLE_SEP } from "./audit/store";
import { RULE_META } from "./core/ruleMeta";
import { reviewedRules, unmarkReviewed } from "./core/reviewed";
import { toPlainText, truncate } from "./core/text";
import SeverityIcon from "./SeverityIcon";
import { useBlockActions } from "./core/blockActions";

const AI_KINDS = {
  links: __("Link text", "bears-accessibility"),
  headings: __("Heading", "bears-accessibility"),
  language: __("Text in another language", "bears-accessibility"),
  "page-language": __("Site language", "bears-accessibility"),
  alts: __("Text alternative", "bears-accessibility"),
};

const snippet = (block) => {
  const a = block.attributes || {};
  const text = toPlainText(a.content || a.text || a.caption || "");
  if (text) return truncate(text, 60);
  const src = a.url || a.src || "";
  return src ? src.split("/").pop().split("?")[0] : "";
};

/** Everything marked "This is not a problem here" (rule marks on blocks + AI dismissals). */
export const useMarkedItems = (allBlocks, dismissed) => {
  const { updateBlockAttributes, selectBlock } = useBlockActions();
  const { undismiss } = useDispatch(STORE);
  const items = [];
  for (const block of allBlocks || []) {
    for (const ruleId of reviewedRules(block)) {
      items.push({
        key: `rule:${block.clientId}:${ruleId}`,
        title: RULE_META[ruleId]?.title || ruleId,
        detail: snippet(block),
        restore: () => {
          // Old (1.3.0) marks live in the block; newer ones in post meta.
          const attrs = unmarkReviewed(block, ruleId);
          if (attrs) updateBlockAttributes(block.clientId, attrs);
        },
        show: () => selectBlock(block.clientId),
      });
    }
  }
  for (const [key, label] of Object.entries(dismissed || {})) {
    const audit = key.split(":")[0];
    if (!AI_KINDS[audit]) continue;
    // Newer labels carry the card title: "Title\u001fcontent".
    const [title, text] = typeof label === "string" && label.includes(TITLE_SEP) ? label.split(TITLE_SEP) : ["", label];
    items.push({
      key: `ai:${key}`,
      title: title || AI_KINDS[audit],
      detail: typeof text === "string" ? truncate(text, 60) : "",
      restore: () => undismiss(key),
    });
  }
  return items;
};

const Quote = ({ text }) =>
  text ? (
    <span className="bears-task__detail">
      {sprintf(
        /* translators: %s: quoted text */
        __("“%s”", "bears-accessibility"),
        truncate(text, 60),
      )}
    </span>
  ) : null;

/** Two groups, each only when it has items: Fixed, and Dismissed (not a problem). */
const DoneList = ({ fixed, marked }) => (
  <>
    {fixed.length > 0 && (
      <details className="bears-task-group bears-task-group--done">
        <summary>
          <SeverityIcon severity="done" size={14} />{" "}
          {sprintf(/* translators: %d: number of fixed issues */ __("Fixed (%d)", "bears-accessibility"), fixed.length)}
        </summary>
        <ul>
          {fixed.map((it) => (
            <li key={it.key} className="bears-task bears-task--fixed">
              <SeverityIcon severity="done" size={14} />
              <span className="bears-task__main">
                <span className="bears-task__title">{it.title}</span>
                <Quote text={it.mark} />
              </span>
            </li>
          ))}
        </ul>
        <p className="bears-muted">{__("To undo a fix, use Undo in the editor.", "bears-accessibility")}</p>
      </details>
    )}
    {marked.length > 0 && (
      <details className="bears-task-group bears-task-group--dismissed">
        <summary>
          <SeverityIcon severity="dismissed" size={14} />{" "}
          {sprintf(/* translators: %d: number of issues marked as not a problem */ __("Dismissed (%d)", "bears-accessibility"), marked.length)}
        </summary>
        <ul>
          {marked.map((item) => (
            <li key={item.key} className="bears-task bears-task--marked">
              <SeverityIcon severity="dismissed" size={14} />
              <span className="bears-task__main">
                <span className="bears-task__title">{item.title}</span>
                <Quote text={item.detail} />
                <span className="bears-task__status">{__("Marked as not a problem", "bears-accessibility")}</span>
                <Button
                  variant="link"
                  className="bears-task__action"
                  onClick={() => {
                    item.restore();
                    item.show?.();
                    speak(__("Shown again.", "bears-accessibility"), "polite");
                  }}
                >
                  {__("Restore", "bears-accessibility")}
                </Button>
              </span>
            </li>
          ))}
        </ul>
      </details>
    )}
  </>
);

export default DoneList;

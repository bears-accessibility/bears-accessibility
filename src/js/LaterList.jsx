/**
 * "Fix later": issues the editor postponed in this editing session.
 * They are still to do (counted in "To do" and in the bar); they only left
 * the card queue so the editor can get through the rest.
 */
import { __, _n, sprintf } from "@wordpress/i18n";
import { Button, Icon } from "@wordpress/components";
import { scheduled } from "@wordpress/icons";
import { describeProblem } from "./core/ruleMeta";
import SeverityIcon from "./SeverityIcon";
import { quote, truncate } from "./core/text";
import SaveReminder from "./SaveReminder";

/** Bottom list: "Fix later (N)"; a click brings the issue back and opens it. */
const LaterList = ({ items, onSelect, open = false }) => {
  if (!items.length) return null;
  return (
    <details className="bears-task-group bears-task-group--later" open={open || undefined}>
      <summary>
        <Icon icon={scheduled} size={16} />{" "}
        {sprintf(
          /* translators: %d: number of postponed issues */
          __("Fix later (%d)", "bears-accessibility"),
          items.length,
        )}
      </summary>
      <ul>
        {items.map((p) => {
          const d = describeProblem(p);
          return (
            <li key={p.key}>
              <Button variant="link" className={`bears-task bears-task--${p.severity}`} onClick={() => onSelect(p.key)}>
                <SeverityIcon severity={p.severity} size={10} />
                <span className="bears-task__main">
                  <span className="bears-task__title">{d.title}</span>
                  {p.mark && <span className="bears-task__detail">{quote(truncate(p.mark, 50))}</span>}
                </span>
              </Button>
            </li>
          );
        })}
      </ul>
    </details>
  );
};

/** Shown instead of a card when only postponed issues are left. No congratulations. */
export const LaterLeft = ({ count, onResume, headingRef }) => (
  <div className="bears-later-left">
    <span className="bears-later-left__icon" aria-hidden="true">
      <Icon icon={scheduled} size={36} />
    </span>
    <h3 className="bears-later-left__title" tabIndex={-1} ref={headingRef}>
      {sprintf(
        /* translators: %d: number of postponed issues */
        _n("%d issue left to fix", "%d issues left to fix", count, "bears-accessibility"),
        count,
      )}
    </h3>
    <p>
      {_n(
        "You postponed this issue. It still needs your attention.",
        "You postponed these issues. They still need your attention.",
        count,
        "bears-accessibility",
      )}
    </p>
    <Button variant="primary" className="bears-later-left__button" onClick={onResume} __next40pxDefaultSize>
      {__("Resume fixing", "bears-accessibility")}
    </Button>
    <SaveReminder />
  </div>
);

export default LaterList;

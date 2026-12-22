/**
 * "More to do (N)" – bottom of the panel: every other issue, most important
 * first, so the editor can jump to any of them. Short title on the left, the
 * affected text under it, the category on the right.
 */
import { __, sprintf } from "@wordpress/i18n";
import { Button, Icon } from "@wordpress/components";
import { listView } from "@wordpress/icons";
import { CATEGORIES, describeProblem } from "./core/ruleMeta";
import SeverityIcon from "./SeverityIcon";
import { quote, truncate } from "./core/text";

const OtherTasks = ({ problems, currentIndex, onSelect }) => {
  const others = problems.map((p, i) => ({ p, i })).filter(({ i }) => i !== currentIndex);
  if (!others.length) return null;
  return (
    <details className="bears-task-group bears-other-tasks">
      <summary>
        <Icon icon={listView} size={16} />{" "}
        {sprintf(
          /* translators: %d: number of other issues */
          __("More to do (%d)", "bears-accessibility"),
          others.length,
        )}
      </summary>
      <ul>
        {others.map(({ p, i }) => {
          const d = describeProblem(p);
          const detail = p.mark || "";
          return (
            <li key={p.key}>
              <Button variant="link" className={`bears-task bears-task--${p.severity}`} onClick={() => onSelect(i)}>
                <SeverityIcon severity={p.severity} size={10} />
                <span className="bears-task__main">
                  <span className="bears-task__title">{d.title}</span>
                  {detail && <span className="bears-task__detail">{quote(truncate(detail, 50))}</span>}
                </span>
                <span className="bears-task__cat">{CATEGORIES[d.category] || d.category}</span>
              </Button>
            </li>
          );
        })}
      </ul>
    </details>
  );
};

export default OtherTasks;

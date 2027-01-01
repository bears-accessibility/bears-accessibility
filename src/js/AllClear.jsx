/**
 * Shown in place of the card when nothing is left to fix. Honest wording:
 * "all DETECTED issues", and how many were fixed or only marked.
 */
import { __, _n, sprintf } from "@wordpress/i18n";
import SeverityIcon from "./SeverityIcon";
import SaveReminder from "./SaveReminder";

const AllClear = ({ fixed, dismissed, empty }) => empty ? (
  <div className="bears-all-clear">
    <h3 className="bears-all-clear__title">{__("Nothing to check yet", "bears-accessibility")}</h3>
    <p className="bears-all-clear__lead">{__("BEARS checks the accessibility of this content while you edit.", "bears-accessibility")}</p>
    <SaveReminder />
  </div>
) : (
  <div className="bears-all-clear">
    <span className="bears-all-clear__icon" aria-hidden="true">
      <SeverityIcon severity="done" size={32} />
    </span>
    <h3 className="bears-all-clear__title">
      {fixed > 0
        ? __("Great work!", "bears-accessibility")
        : dismissed > 0
          ? __("Nothing left to do", "bears-accessibility")
          : __("No issues found", "bears-accessibility")}
    </h3>
    <p className="bears-all-clear__lead">
      {fixed > 0 || dismissed > 0
        ? __("All detected issues are addressed.", "bears-accessibility")
        : __("BEARS checks the accessibility of this content while you edit.", "bears-accessibility")}
    </p>
    {fixed > 0 && (
      <p>
        {sprintf(
          /* translators: %d: number of fixed issues */
          _n(
            "You fixed %d accessibility issue, making your content more accessible to visitors.",
            "You fixed %d accessibility issues, making your content more accessible to visitors.",
            fixed,
            "bears-accessibility",
          ),
          fixed,
        )}
      </p>
    )}
    {dismissed > 0 && (
      <p>
        {sprintf(
          /* translators: %d: number of issues marked as not a problem */
          _n(
            "%d issue was marked as not a problem.",
            "%d issues were marked as not a problem.",
            dismissed,
            "bears-accessibility",
          ),
          dismissed,
        )}
      </p>
    )}
    <SaveReminder />
  </div>
);

export default AllClear;

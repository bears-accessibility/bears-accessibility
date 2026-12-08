/**
 * One issue: position + category + navigation, plain-language title, one
 * sentence on who is affected, optional thumbnail, "More information"
 * (long explanation + WCAG reference) and the rule's own fix form.
 */
import { __, sprintf } from "@wordpress/i18n";
import { Button, ExternalLink } from "@wordpress/components";
import { chevronLeft, chevronRight } from "@wordpress/icons";
import { CATEGORIES, describeProblem } from "./core/ruleMeta";
import { SEVERITY } from "./core/settings";

const SEVERITY_LABELS = {
  [SEVERITY.ERROR]: __("Error", "bears-accessibility"),
  [SEVERITY.WARNING]: __("Warning", "bears-accessibility"),
  [SEVERITY.SUGGESTION]: __("Suggestion", "bears-accessibility"),
};

const wcagUrl = (sc) => `https://www.w3.org/WAI/WCAG22/quickref/#${
  {
    "1.1.1": "non-text-content",
    "1.3.1": "info-and-relationships",
    "1.4.3": "contrast-minimum",
    "1.4.4": "resize-text",
    "2.4.4": "link-purpose-in-context",
    "2.4.6": "headings-and-labels",
    "3.1.1": "language-of-page",
    "3.1.2": "language-of-parts",
  }[sc] || ""
}`;

const IssueCard = ({ problem, index, total, onPrev, onNext }) => {
  const d = describeProblem(problem);

  return (
    <div className={`bears-issue bears-issue--${problem.severity}`}>
      <div className="bears-issue__nav">
        <span>
          <span className="bears-dot" aria-hidden="true">●</span>
          <span className="screen-reader-text">{SEVERITY_LABELS[problem.severity]}: </span>
          {sprintf(
            /* translators: 1: issue number, 2: number of issues, 3: category */
            __("%1$d / %2$d · %3$s", "bears-accessibility"),
            index + 1,
            total,
            CATEGORIES[d.category] || d.category,
          )}
          {problem.source === "ai" && (
            <span className="bears-ai-badge">{__("AI", "bears-accessibility")}</span>
          )}
        </span>
        <span>
          <Button icon={chevronLeft} label={__("Previous issue", "bears-accessibility")} size="small" onClick={onPrev} disabled={index === 0} />
          <Button icon={chevronRight} label={__("Next issue", "bears-accessibility")} size="small" onClick={onNext} disabled={index >= total - 1} />
        </span>
      </div>

      <div className="bears-issue__head">
        {d.thumbnail && <img className="bears-issue__thumb" src={d.thumbnail} alt="" />}
        <div>
          <h3 className="bears-issue__title">{d.title}</h3>
          {d.impact && <p className="bears-issue__impact">{d.impact}</p>}
        </div>
      </div>

      {(d.details || d.wcag) && (
        <details className="bears-issue__more">
          <summary>{__("More information", "bears-accessibility")}</summary>
          {d.details && <p>{d.details}</p>}
          {d.wcag && (
            <p>
              <ExternalLink href={wcagUrl(d.wcag)}>
                {sprintf(
                  /* translators: 1: WCAG success criterion, 2: conformance level */
                  __("WCAG %1$s (level %2$s)", "bears-accessibility"),
                  d.wcag,
                  d.level,
                )}
              </ExternalLink>
            </p>
          )}
        </details>
      )}

      {problem.fixComponent && <div className="bears-issue__fix">{problem.fixComponent}</div>}
    </div>
  );
};

export default IssueCard;

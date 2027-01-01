/**
 * One issue: position + category + navigation, plain-language title, one
 * sentence on who is affected, optional thumbnail, "More information"
 * (long explanation + WCAG reference) and the rule's own fix form.
 */
import { __, _n, sprintf } from "@wordpress/i18n";
import { useEffect, useMemo, useRef, useState } from "@wordpress/element";
import { ActionBar, ActionBarContext, CardContext } from "./ActionBar";
import { Button, ExternalLink } from "@wordpress/components";
import { scheduled, chevronLeft, chevronRight } from "@wordpress/icons";
import SeverityIcon from "./SeverityIcon";
import { CATEGORIES, describeProblem } from "./core/ruleMeta";
import { SEVERITY } from "./core/settings";
import { getBlockType } from "@wordpress/blocks";
import { toPlainText, truncate } from "./core/text";

/** Same value twice (e.g. a bare URL as link text and as destination): keep the first. */
const factKey = (value) => String(value).replace(/^[“"„']|[”"']$/g, "").trim().toLowerCase();
const uniqueFacts = (facts) => {
  const seen = new Set();
  return facts.filter(([, value]) => {
    const key = factKey(value);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
};

/** Long URLs break after "/", "." and similar, not in the middle of a word. */
/** Key of the card content: the problem and what it currently says. */
const contentKey = (problem) =>
  [problem.key, ...(problem.facts || []).map(([, value]) => (typeof value === "string" || typeof value === "number" ? value : ""))].join("\u001f");

const breakable = (value) => {
  if (typeof value !== "string" || !/[/.?&=_-]/.test(value) || value.length <= 24) return value;
  return value.split(/(?<=[/.?&=_-])/).flatMap((part, i) => (i ? [<wbr key={i} />, part] : [part]));
};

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
    "1.2.1": "audio-only-and-video-only-prerecorded",
    "1.2.2": "captions-prerecorded",
    "1.3.3": "sensory-characteristics",
    "1.4.2": "audio-control",
    "1.4.5": "images-of-text",
    "1.4.8": "visual-presentation",
    "1.4.11": "non-text-contrast",
    "2.2.2": "pause-stop-hide",
    "2.4.1": "bypass-blocks",
    "2.4.2": "page-titled",
    "3.1.4": "abbreviations",
    "3.1.5": "reading-level",
    "4.1.2": "name-role-value",
  }[sc] || ""
}`;

/**
 * Position, category and the arrows. Rendered in the fixed top of the panel
 * (not in the scrolling card), so the arrows never move.
 */
/**
 * "In the post": the text around the issue (marked), or the image / media
 * file, so the issue can be understood without seeing the canvas. Shown on
 * narrow screens only (CSS), where the panel covers the whole editor.
 */
const ContextPreview = ({ problem }) => {
  const block = problem.block;
  if (!block) return null;
  const a = block.attributes || {};
  const text = toPlainText(a.content || a.text || a.caption || a.value || "");
  const mark = (problem.mark || "").trim();
  const typeTitle = getBlockType?.(block.name)?.title || block.name;

  let body = null;
  if (text) {
    const at = mark ? text.indexOf(mark) : -1;
    if (at >= 0) {
      const start = Math.max(0, at - 70);
      const end = Math.min(text.length, at + mark.length + 70);
      body = (
        <>
          {start > 0 && "…"}
          {text.slice(start, at)}
          <mark>{mark}</mark>
          {text.slice(at + mark.length, end)}
          {end < text.length && "…"}
        </>
      );
    } else {
      body = truncate(text, 180);
    }
  } else if (a.url && /image|cover|media-text/.test(block.name)) {
    body = <img src={a.url} alt="" className="bears-context__img" />;
  } else if (a.src || a.url) {
    body = <span className="bears-context__file">{String(a.src || a.url).split("/").pop().split("?")[0]}</span>;
  }
  if (!body) return null;
  return (
    <div className="bears-context">
      <span className="bears-context__label">
        {sprintf(
          /* translators: %s: block type, e.g. Paragraph */
          __("In the editor (%s)", "bears-accessibility"),
          typeTitle,
        )}
      </span>
      <div className="bears-context__body">{body}</div>
    </div>
  );
};

export const IssueNav = ({ problem, index, total, onPrev, onNext, focusPager = null, onPagerFocused, onLater = null }) => {
  const d = describeProblem(problem);
  const prevRef = useRef(null);
  const nextRef = useRef(null);

  // The nav is NOT re-created on paging, so focus simply stays on the arrow.
  // Fallback: if focus was lost anyway, put it back on the arrow that was used.
  useEffect(() => {
    if (!focusPager) return;
    const target = focusPager === "prev" ? prevRef.current : nextRef.current;
    if (target && document.activeElement !== target) target.focus();
    onPagerFocused?.();
  }, [focusPager, problem.key]);

  const isFirst = index === 0;
  const isLast = index >= total - 1;

  return (
    <div className={`bears-issue__nav bears-issue--${problem.severity}`}>
        <span>
          <span className="bears-dot" aria-hidden="true"><SeverityIcon severity={problem.severity} size={10} /></span>
          <span className="screen-reader-text">{SEVERITY_LABELS[problem.severity]}: </span>
          {sprintf(
            /* translators: 1: issue number, 2: number of issues, 3: category */
            __("%1$d / %2$d · %3$s", "bears-accessibility"),
            index + 1,
            total,
            CATEGORIES[d.category] || d.category,
          )}
          {(problem.source === "ai" || problem.aiAdvice) && (
            <span className="bears-ai-badge">{__("AI", "bears-accessibility")}</span>
          )}
        </span>
        <span>
          {/* aria-disabled instead of disabled: the button stays in the tab
              order at the first/last card, so keyboard users do not lose it. */}
          <Button ref={prevRef} icon={chevronLeft} label={__("Previous issue", "bears-accessibility")} size="small" aria-disabled={isFirst} onClick={isFirst ? undefined : onPrev} />
          <Button ref={nextRef} icon={chevronRight} label={__("Next issue", "bears-accessibility")} size="small" aria-disabled={isLast} onClick={isLast ? undefined : onNext} />
          {onLater && (
            <>
              <span className="bears-issue__nav-sep" aria-hidden="true" />
              {/* Postpone: the issue stays on the to-do list, only leaves the queue. */}
              <Button icon={scheduled} label={__("Fix later", "bears-accessibility")} showTooltip size="small" onClick={onLater} />
            </>
          )}
        </span>
      </div>
  );
};

const IssueCard = ({ problem, total, focusTitle = false, onTitleFocused, fixedMsg = "" }) => {
  // AI state of this card's fix form: busy → the fields show a placeholder
  // shimmer and are read-only; filled → the new values are briefly marked.
  const [aiState, setAiStateRaw] = useState("idle");
  const [barEl, setBarEl] = useState(null);
  const filledTimer = useRef(0);
  const cardContext = useMemo(
    () => ({
      setAiState: (state) => {
        window.clearTimeout(filledTimer.current);
        setAiStateRaw(state);
        if (state === "filled") filledTimer.current = window.setTimeout(() => setAiStateRaw("idle"), 2500);
      },
    }),
    [],
  );
  useEffect(() => () => window.clearTimeout(filledTimer.current), []);
  const d = describeProblem(problem);
  const titleRef = useRef(null);

  // Keyboard / screen reader users: after a fix the card disappears under
  // them, so move focus to the next card's title.
  useEffect(() => {
    if (focusTitle && titleRef.current) {
      titleRef.current.focus();
      onTitleFocused?.();
    }
  }, [focusTitle, problem.key]);

  // A double click must not go on to press a button of the next card, which
  // appears at the same place.
  const key = contentKey(problem);
  const shown = useRef({ key, at: 0 });
  if (shown.current.key !== key) shown.current = { key, at: Date.now() };
  const ignoreSecondClick = (event) => {
    if (!event.target.closest("button") || (event.detail < 2 && (!event.detail || Date.now() - shown.current.at > 400))) return;
    event.preventDefault();
    event.stopPropagation();
  };

  return (
    <div className={`bears-issue bears-issue--${problem.severity}`}>
      {/* Keyed: a new problem gets a fresh fix form; the nav above stays.
          The facts are part of the key, so a changed problem of the same
          block (e.g. the next phrase, fewer empty cells) never keeps the
          old form contents. */}
      <div key={key} className="bears-issue__content" onClickCapture={ignoreSecondClick}>
        <div className="bears-issue__head">
          {d.thumbnail && <img className="bears-issue__thumb" src={d.thumbnail} alt="" />}
          <div>
            <h3 className="bears-issue__title" tabIndex={-1} ref={titleRef}>
              {fixedMsg && (
                <span className="screen-reader-text">
                  {fixedMsg}{" "}
                  {sprintf(
                    /* translators: %d: number of issues still to fix (followed by the next issue's title) */
                    _n(
                      "%d unfixed issue left, the next one:",
                      "%d unfixed issues left, the next one:",
                      total,
                      "bears-accessibility",
                    ),
                    total,
                  )}{" "}
                </span>
              )}
              {d.title}
            </h3>
            {/* Phones: the panel covers the post, so show where the issue is. */}
            <ContextPreview problem={problem} />
            {/* Optional short label/value list (e.g. site language vs content language). */}
            {problem.facts?.length > 0 && (
              <dl className="bears-facts">
                {uniqueFacts(problem.facts).map(([label, value]) => (
                  <div key={label} className={String(value).length > 24 ? "is-long" : undefined}>
                    <dt>{label}</dt>
                    <dd>{breakable(value)}</dd>
                  </div>
                ))}
              </dl>
            )}
            {d.impact && <p className="bears-issue__impact">{d.impact}</p>}
            {/* The exact words the card is about (also marked in the editor). */}
            {problem.mark && !problem.facts?.length && (
              <p className="bears-issue__target">
                {sprintf(
                  /* translators: %s: quoted text */
                  __("“%s”", "bears-accessibility"),
                  problem.mark,
                )}
              </p>
            )}
          </div>
        </div>

        {(d.details || d.wcag) && (
          <details className="bears-issue__more">
            <summary>{__("Why it matters", "bears-accessibility")}</summary>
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

        {/* Same structure on every card: a separated "Recommended fix" block. */}
        {problem.fixComponent && (
          <ActionBarContext.Provider value={barEl}>
          <CardContext.Provider value={cardContext}>
            <div
              className={`bears-issue__fix bears-fix-section${aiState === "busy" ? " is-ai-busy" : ""}${aiState === "filled" ? " is-ai-filled" : ""}`}
              aria-busy={aiState === "busy" || undefined}
            >
              <p className="bears-fix-section__label">{__("Recommended fix", "bears-accessibility")}</p>
              {problem.fixComponent}
            </div>
          </CardContext.Provider>
          {/* The card's last part: "not a problem", the AI line and the buttons.
              It sticks to the bottom of the panel while the card is read and
              settles at the card's end, so it always belongs to the card. */}
          <ActionBar barRef={setBarEl} />
          </ActionBarContext.Provider>
        )}
      </div>
    </div>
  );
};

export default IssueCard;

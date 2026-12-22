/**
 * Top of the panel: how much is left and how much is done.
 *
 * One line of totals (To do, Fixed, Dismissed) with the settings button, a
 * tracker with one tick per issue (fixed green, dismissed gray, open by
 * severity) and a short legend. When nothing is open, "No open issues" takes
 * the legend's place.
 */
import { useEffect, useRef, useState } from "@wordpress/element";
import { Button } from "@wordpress/components";
import { cog, scheduled } from "@wordpress/icons";
import { __, _n, sprintf } from "@wordpress/i18n";
import { SEVERITY } from "./core/settings";
import SeverityIcon from "./SeverityIcon";

const reducedMotion = () => window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

/** Counts smoothly from the previous value to the new one (about 0.4 s). */
const useAnimatedNumber = (value) => {
  const [shown, setShown] = useState(value);
  const from = useRef(value);
  useEffect(() => {
    if (reducedMotion() || from.current === value) {
      from.current = value;
      setShown(value);
      return undefined;
    }
    const start = performance.now();
    const a = from.current;
    let frame;
    const step = (now) => {
      const t = Math.min(1, (now - start) / 400);
      const eased = 1 - Math.pow(1 - t, 3);
      setShown(Math.round(a + (value - a) * eased));
      if (t < 1) frame = requestAnimationFrame(step);
      else from.current = value;
    };
    frame = requestAnimationFrame(step);
    return () => {
      cancelAnimationFrame(frame);
      from.current = value;
    };
  }, [value]);
  return shown;
};

/**
 * Word for a counted severity, taken from the existing "%d error" strings
 * (the number is shown separately). Plain "Error" would collide with the
 * severity label of the same text, which has no plural forms.
 */
const countLabel = (text, n) => sprintf(text, n).replace(/^\s*\d+\s*/, "");

/**
 * The count row and the bar stay at the top of the panel while scrolling.
 * The WordPress panel header may itself be sticky; sit right under it.
 */
const useStickyTop = (ref) => {
  useEffect(() => {
    const el = ref.current;
    const header = el?.closest(".interface-complementary-area")?.querySelector(".interface-complementary-area-header");
    if (!el || !header) return undefined;
    const update = () => {
      const sticky = window.getComputedStyle(header).position === "sticky";
      el.style.top = sticky ? `${header.offsetHeight}px` : "0px";
    };
    update();
    const ro = window.ResizeObserver ? new window.ResizeObserver(update) : null;
    ro?.observe(header);
    return () => ro?.disconnect();
  }, [ref]);
};

const CLICKABLE_UP_TO = 50; // above this, ticks get too thin to aim at
const MAX_TICKS = 100; // above this, one tick stands for a few issues

/**
 * Tracker: one small tick per issue, as on a status page. A tick keeps its
 * place and only changes color: open (red, yellow, blue), postponed (outline
 * in the same color), fixed (green), dismissed (gray). Up to 50 issues a tick
 * opens its card; a postponed, fixed or dismissed one opens its list below (mouse; keyboard
 * users have the arrows and the lists below, so the ticks are not tab stops).
 * Above 100 issues, a tick stands for a small group.
 */
const Tracker = ({ items, currentKey, onPick, onList }) => {
  const total = items.length;
  if (!total) return null;
  const group = total > MAX_TICKS ? Math.ceil(total / MAX_TICKS) : 1;

  let ticks = items;
  if (group > 1) {
    // Squeeze runs of the same look into fewer ticks, keeping the order.
    ticks = [];
    let run = null;
    items.forEach((t) => {
      const look = `${t.state}|${t.severity}`;
      if (run && run.look === look) run.n++;
      else {
        run = { look, n: 1, t };
        ticks.push(run);
      }
    });
    ticks = ticks.flatMap((r, ri) =>
      Array.from({ length: Math.ceil(r.n / group) }, (_, i) => ({ ...r.t, key: `g${ri}-${i}`, problem: null })),
    );
  }

  const label = (t) => {
    if (!t.title) return undefined;
    if (t.state === "fixed") return sprintf(/* translators: %s: issue title */ __("Fixed: %s", "bears-accessibility"), t.title);
    if (t.state === "dismissed") return sprintf(/* translators: %s: issue title */ __("Dismissed: %s", "bears-accessibility"), t.title);
    if (t.state === "later") return sprintf(/* translators: %s: issue title */ __("Postponed: %s", "bears-accessibility"), t.title);
    return t.title;
  };

  // The ticks always fill the row: few issues give wide segments (one issue
  // is one full bar), many give thin ticks; above 50 they wrap to a second row.
  const cols = Math.min(Math.max(ticks.length, 1), CLICKABLE_UP_TO);
  const clickable = group === 1 && total <= CLICKABLE_UP_TO;
  return (
    <div
      className={`bears-tracker${ticks.length > 40 ? " is-dense" : ""}${ticks.length <= 3 ? " is-few" : ""}`}
      style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}
      aria-hidden="true"
    >
      {ticks.map((t) => {
        const tone = t.state === "fixed" || t.state === "dismissed" ? t.state : t.severity || "dismissed";
        const cls = `bears-tracker__tick is-${tone}${t.state === "later" ? " is-later" : ""}${
          t.key === currentKey ? " is-current" : ""
        }`;
        // Open: go to its card. Postponed, fixed, dismissed: open that list.
        let action = null;
        if (clickable && t.state === "open" && t.problem && onPick) action = () => onPick(t.problem);
        else if (clickable && t.state !== "open" && onList) action = () => onList(t.state);
        return action ? (
          <button key={t.key} type="button" tabIndex={-1} className={cls} title={label(t)} onClick={action} />
        ) : (
          <span key={t.key} className={cls} title={label(t)} />
        );
      })}
    </div>
  );
};

/** Opens a list at the bottom of the panel and moves the focus to it. */
const openList = (from, selector) => {
  const details = from?.closest(".bears-sidebar")?.querySelector(selector);
  if (!details) return;
  details.open = true;
  details.scrollIntoView?.({ block: "nearest", behavior: reducedMotion() ? "auto" : "smooth" });
  details.querySelector("summary")?.focus();
};

const Summary = ({
  problems,
  done,
  dismissed = 0,
  summaryRef,
  fixedMsg,
  settingsUrl,
  postponedCount = 0,
  trackerItems = [],
  currentKey = null,
  onPick,
}) => {
  const stickyRef = useRef(null);
  useStickyTop(stickyRef);
  const count = (severity) => problems.filter((p) => p.severity === severity).length;
  const errors = count(SEVERITY.ERROR);
  const warnings = count(SEVERITY.WARNING);
  const suggestions = count(SEVERITY.SUGGESTION);
  const left = problems.length;
  const shownLeft = useAnimatedNumber(left);
  const shownDone = useAnimatedNumber(done);

  const spoken = sprintf(
    /* translators: 1: issues left, 2: errors among them, 3: issues fixed, 4: issues marked as not a problem */
    __("Accessibility: %1$d left, %2$d of them errors. %3$d fixed, %4$d dismissed.", "bears-accessibility"),
    left,
    errors,
    done,
    dismissed,
  );

  // Only postponed issues left: point to them. Nothing left: say so, and
  // point to the dismissed ones (they may deserve a second look).
  const onlyLater = left > 0 && postponedCount === left;
  const clear = left === 0;

  return (
    <div className="bears-summary bears-summary--tracker" ref={stickyRef}>
      <div tabIndex={-1} ref={summaryRef} className="bears-summary__focus">
        {!left && fixedMsg && <span className="screen-reader-text">{fixedMsg} </span>}
        <span className="screen-reader-text">{spoken}</span>
        <div className="bears-summary__top" aria-hidden="true">
          <span className="bears-total bears-total--todo">
            <span className="bears-total__value">{shownLeft}</span> {__("To do", "bears-accessibility")}
          </span>
          <span className="bears-total bears-total--fixed">
            <span className="bears-total__value">{shownDone}</span> {__("Fixed", "bears-accessibility")}
          </span>
          <span className="bears-total bears-total--dismissed">
            <span className="bears-total__value">{dismissed}</span> {__("Dismissed", "bears-accessibility")}
          </span>
        </div>
        {settingsUrl && (
          <Button
            className="bears-summary__settings"
            href={settingsUrl}
            icon={cog}
            size="small"
            label={__("BEARS settings", "bears-accessibility")}
          />
        )}
        <Tracker
          items={trackerItems}
          currentKey={currentKey}
          onPick={onPick}
          onList={(state) =>
            openList(
              stickyRef.current,
              { later: ".bears-task-group--later", fixed: ".bears-task-group--done", dismissed: ".bears-task-group--dismissed" }[state],
            )
          }
        />
        {clear ? (
          <p className="bears-summary__clear">
            <SeverityIcon severity="done" size={18} />
            {__("No open issues", "bears-accessibility")}
          </p>
        ) : (
          <ul className="bears-legend" aria-hidden="true">
            <li className="bears-legend__item bears-legend__item--error">
              <span className="bears-legend__dot" />
              <strong>{errors}</strong> {countLabel(_n("%d error", "%d errors", errors, "bears-accessibility"), errors)}
            </li>
            <li className="bears-legend__item bears-legend__item--warning">
              <span className="bears-legend__dot" />
              <strong>{warnings}</strong> {countLabel(_n("%d warning", "%d warnings", warnings, "bears-accessibility"), warnings)}
            </li>
            <li className="bears-legend__item bears-legend__item--suggestion">
              <span className="bears-legend__dot" />
              <strong>{suggestions}</strong> {countLabel(_n("%d suggestion", "%d suggestions", suggestions, "bears-accessibility"), suggestions)}
            </li>
          </ul>
        )}
      </div>

      {onlyLater && (
        <Button
          variant="link"
          className="bears-summary__review"
          icon={scheduled}
          onClick={(e) => openList(e.currentTarget, ".bears-task-group--later")}
        >
          {sprintf(
            /* translators: %d: number of issues set aside with "Fix later" */
            _n("Review %d postponed issue", "Review %d postponed issues", postponedCount, "bears-accessibility"),
            postponedCount,
          )}
        </Button>
      )}
      {clear && dismissed > 0 && (
        <Button
          variant="link"
          className="bears-summary__review"
          onClick={(e) => openList(e.currentTarget, ".bears-task-group--dismissed")}
        >
          {sprintf(
            /* translators: %d: number of issues marked as not a problem */
            _n("Review %d dismissed issue", "Review %d dismissed issues", dismissed, "bears-accessibility"),
            dismissed,
          )}
        </Button>
      )}
    </div>
  );
};

export default Summary;

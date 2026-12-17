/**
 * Top of the panel (1.3): how much is left and how much is done.
 *
 * One bar: green = fixed in this session, then what is left by severity
 * (red errors, yellow warnings, blue suggestions). Segment widths animate, so
 * when new issues arrive (typing, an AI check) the bar re-balances smoothly
 * instead of jumping; a short "+N" tag says where the new ones came from.
 */
import { useEffect, useRef, useState } from "@wordpress/element";
import { Button } from "@wordpress/components";
import { cog } from "@wordpress/icons";
import { __, _n, sprintf } from "@wordpress/i18n";
import { SEVERITY } from "./core/settings";
import SeverityIcon from "./SeverityIcon";

const GAP = 2; // px between bar segments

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

/** Big number with a label under it (To do / Fixed / Dismissed). */
const Stat = ({ tone, value, label, extra = null }) => (
  <span className={`bears-stat bears-stat--${tone}`} aria-hidden="true">
    <span className="bears-stat__value">
      {value}
      {extra}
    </span>
    <span className="bears-stat__label">{label}</span>
  </span>
);

/**
 * Word for a counted severity, taken from the existing "%d error" strings
 * (the number is shown separately). Plain "Error" would collide with the
 * severity label of the same text, which has no plural forms.
 */
const countLabel = (text, n) => sprintf(text, n).replace(/^\s*\d+\s*/, "");

/** Severity column: shape + number, label under it. */
const Sev = ({ tone, value, label }) => (
  <span className={`bears-sev bears-sev--${tone}`}>
    <span className="bears-sev__value">
      <SeverityIcon severity={tone} size={10} />
      {value}
    </span>
    <span className="bears-sev__label">{label}</span>
  </span>
);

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

const Summary = ({ problems, done, dismissed = 0, newFromAi, summaryRef, fixedMsg, settingsUrl }) => {
  const stickyRef = useRef(null);
  useStickyTop(stickyRef);
  const count = (severity) => problems.filter((p) => p.severity === severity).length;
  const errors = count(SEVERITY.ERROR);
  const warnings = count(SEVERITY.WARNING);
  const suggestions = count(SEVERITY.SUGGESTION);
  const left = problems.length;
  const shownLeft = useAnimatedNumber(left);
  const shownDone = useAnimatedNumber(done);

  // What is left first (red, yellow, blue), then what is done (green, gray).
  const segments = [
    ["error", errors],
    ["warning", warnings],
    ["suggestion", suggestions],
    ["done", done],
    ["dismissed", dismissed],
  ];

  // Widths in whole DEVICE pixels (Windows display scaling 125 % / 150 % makes
  // CSS pixels fractional): otherwise edges blur and gaps look uneven.
  // Largest-remainder rounding keeps the total exact.
  const barRef = useRef(null);
  const [barWidth, setBarWidth] = useState(0);
  const dpr = window.devicePixelRatio || 1;
  useEffect(() => {
    const el = barRef.current;
    if (!el) return undefined;
    const measure = () => setBarWidth(el.getBoundingClientRect().width);
    measure();
    const ro = window.ResizeObserver ? new window.ResizeObserver(measure) : null;
    ro?.observe(el);
    window.addEventListener("resize", measure); // also fires when the zoom changes
    return () => {
      ro?.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, []);
  const gapDev = Math.max(1, Math.round(GAP * dpr));
  const visible = segments.map(([, v]) => v > 0);
  const pixelGaps = visible.map((v, i) => v && visible.slice(0, i).some(Boolean));
  const total = segments.reduce((n, [, v]) => n + v, 0);
  const room = Math.max(0, Math.floor(barWidth * dpr) - pixelGaps.filter(Boolean).length * gapDev);
  const exact = segments.map(([, v]) => (total ? (v / total) * room : 0));
  const devWidths = exact.map(Math.floor);
  let rest = room - devWidths.reduce((a, b) => a + b, 0);
  exact
    .map((x, i) => [x - Math.floor(x), i])
    .sort((a, b) => b[0] - a[0])
    .forEach(([, i]) => {
      if (rest > 0 && total) {
        devWidths[i] += 1;
        rest -= 1;
      }
    });
  const pixelWidths = devWidths.map((w) => w / dpr);
  const gapCss = gapDev / dpr;

  const spoken = sprintf(
    /* translators: 1: issues left, 2: errors among them, 3: issues fixed, 4: issues marked as not a problem */
    __("Accessibility: %1$d left, %2$d of them errors. %3$d fixed, %4$d dismissed.", "bears-accessibility"),
    left,
    errors,
    done,
    dismissed,
  );

  return (
    <>
    {/* One card, kept at the top while scrolling: count, bar and severity chips. */}
    <div className="bears-summary" ref={stickyRef}>
      <div tabIndex={-1} ref={summaryRef} className="bears-summary__focus">
        {!left && fixedMsg && <span className="screen-reader-text">{fixedMsg} </span>}
        <span className="screen-reader-text">{spoken}</span>
        <div className="bears-summary__head">
          <Stat
            tone="todo"
            value={shownLeft}
            label={__("To do", "bears-accessibility")}
            extra={
              newFromAi > 0 && (
                <span className="bears-summary__new">
                  {sprintf(
                    /* translators: %d: new issues found by the AI check */
                    __("+%d AI", "bears-accessibility"),
                    newFromAi,
                  )}
                </span>
              )
            }
          />
          <Stat tone="fixed" value={shownDone} label={__("Fixed", "bears-accessibility")} />
          <Stat tone="dismissed" value={dismissed} label={__("Dismissed", "bears-accessibility")} />
        {settingsUrl && (
            <Button
              className="bears-summary__settings"
              href={settingsUrl}
              icon={cog}
              size="small"
              label={__("BEARS settings", "bears-accessibility")}
            />
          )}
        </div>
        <div className="bears-progress" aria-hidden="true" ref={barRef}>
          {segments.map(([tone], i) => (
            <span
              key={tone}
              className={`bears-progress__seg bears-progress__seg--${tone}`}
              style={{ width: `${pixelWidths[i]}px`, marginLeft: pixelGaps[i] ? `${gapCss}px` : 0 }}
            />
          ))}
        </div>

        {/* Three equal columns: the layout never shifts as numbers change. */}
        <div className="bears-summary__sevs" aria-hidden="true">
          <Sev tone="error" value={errors} label={countLabel(_n("%d error", "%d errors", errors, "bears-accessibility"), errors)} />
          <Sev tone="warning" value={warnings} label={countLabel(_n("%d warning", "%d warnings", warnings, "bears-accessibility"), warnings)} />
          <Sev tone="suggestion" value={suggestions} label={countLabel(_n("%d suggestion", "%d suggestions", suggestions, "bears-accessibility"), suggestions)} />
        </div>
      </div>
    </div>

    </>
  );
};

export default Summary;

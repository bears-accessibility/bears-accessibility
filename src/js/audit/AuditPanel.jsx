/**
 * Step 2 of the status: "Meaning" (AI) check. Runs the batch audits on
 * explicit request (or on save, if enabled in Settings → BEARS).
 *
 * Request budget per click: one request per audit type (images: one per six),
 * and only for items that changed since the last successful check.
 */
import { __, _n, sprintf } from "@wordpress/i18n";
import { speak } from "@wordpress/a11y";
import { Button, Dropdown, Spinner } from "@wordpress/components";
import { useMemo } from "@wordpress/element";
import { info } from "@wordpress/icons";
import { useSelect } from "@wordpress/data";
import { STORE } from "./store";
import { isChecked } from "./persist";
import { AUDITS } from "./audits";
import { collectAll, runAudits } from "./runner";
import { aiIcon } from "../ai/AiButton";
import SeverityIcon from "../SeverityIcon";
import { settings } from "../core/settings";


/**
 * "ⓘ" after "AI check": what the check does, what it sends and how it differs
 * from the AI buttons on the cards. The editor's own Dropdown: it opens on
 * click (keyboard and touch too) and closes on a click outside or Escape.
 */
export const AiCheckInfo = ({ notes = [] }) => (
  <Dropdown
    className="bears-ai-info"
    contentClassName="bears-ai-info__popover"
    // Focus moves into the text (it has no links), so a click anywhere else
    // closes it at once.
    popoverProps={{ placement: "bottom-start", focusOnMount: true }}
    renderToggle={({ isOpen, onToggle }) => (
      <Button
        icon={info}
        size="small"
        className="bears-ai-info__button"
        label={__("What does the AI check do?", "bears-accessibility")}
        aria-expanded={isOpen}
        onClick={onToggle}
      />
    )}
    renderContent={() => (
      <div className="bears-ai-info__body">
        <p>
          {__(
            "The AI check reads the whole page once and looks for what the built-in rules can't judge: headings that don't describe their section, unclear link texts, image descriptions that don't fit, table structure and passages in another language.",
            "bears-accessibility",
          )}
        </p>
        <p>
          {__(
            "It sends the page's text and images to the AI service set up in Settings. What it finds appears as cards marked “AI”. After you edit the page, it checks only the changed parts.",
            "bears-accessibility",
          )}
        </p>
        {notes.filter(Boolean).map((n) => (
          <p key={n} className="bears-ai-info__note">{n}</p>
        ))}
        <p>
          {__(
            "The AI button on a card is different: it only fills in that one fix.",
            "bears-accessibility",
          )}
        </p>
      </div>
    )}
  />
);

/** "Checked: today 13:58" / "Checked: 12 Dec 2026" in the admin language. */
const checkedAt = (seconds) => {
  if (!seconds) return "";
  const d = new Date(seconds * 1000);
  const locale = (settings.lang.ui || "en").replace("_", "-");
  const today = new Date().toDateString() === d.toDateString();
  let text;
  try {
    text = today
      ? new Intl.DateTimeFormat(locale, { hour: "2-digit", minute: "2-digit" }).format(d)
      : new Intl.DateTimeFormat(locale, { year: "numeric", month: "short", day: "numeric" }).format(d);
  } catch (e) {
    text = d.toLocaleString();
  }
  return today
    ? sprintf(
        /* translators: %s: time, e.g. 13:58 */
        __("Checked today at %s", "bears-accessibility"),
        text,
      )
    : sprintf(
        /* translators: %s: date */
        __("Checked on %s", "bears-accessibility"),
        text,
      );
};

const AuditPanel = ({ doc, aiCount = 0, langNote = null, promo = false }) => {
  const auditState = useSelect((select) => select(STORE).getState(), []);
  const collected = useMemo(() => collectAll(doc), [doc]);

  // Started by the user: say so (the button keeps the focus while it runs).
  // "Check again" re-sends every item; the check on save is in AuditKeeper.
  const startCheck = (force = false) => {
    speak(__("Checking content…", "bears-accessibility"), "polite");
    runAudits(doc, { force: force === true });
  };

  const runs = Object.keys(AUDITS).map((key) => auditState.runs[key]).filter(Boolean);
  const restoredAny = Object.values(auditState.restored || {}).some((r) => Object.keys(r.checked || {}).length);
  const checkedAny = runs.length > 0 || restoredAny;

  // Items added or changed since the last check (this session or stored).
  const pending = Object.entries(collected).reduce(
    (n, [key, { items, hashes }]) => n + items.filter((it) => !isChecked(auditState, key, it.id, hashes[it.id])).length,
    0,
  );

  const busy = runs.some((r) => r.status === "running");
  const retrying = runs.some((r) => r.status === "running" && r.retry);
  const failed = runs.filter((r) => r.status === "error");

  // Three clear states (plus "failed" and "changed since"):
  //   not checked  ✦  "AI check" · "Content not checked yet"      [Start]
  //   checking     ◌  "AI check" · "Checking content…" + bar
  //   complete     ✓  "AI check complete" · "3 suggestions found" [Check again]
  const total = Object.keys(AUDITS).length;
  const finished = runs.filter((r) => r.status === "done" || r.status === "error").length;

  let state = "idle";
  let when = "";
  let title = __("AI check", "bears-accessibility");
  let sub = __("Not checked yet", "bears-accessibility");
  let button = { label: __("Start", "bears-accessibility"), onClick: () => startCheck() };

  if (busy) {
    state = "busy";
    sub = retrying
      ? __("The AI service is busy, retrying…", "bears-accessibility")
      : __("Checking content…", "bears-accessibility");
    // The button stays (it is where the keyboard focus is): only its label
    // changes and clicks are ignored. Removing it would drop the focus to the
    // page, and screen readers would start reading the page title.
    button = { label: __("Checking…", "bears-accessibility"), onClick: undefined, busy: true };
  } else if (failed.length) {
    state = "failed";
    // Same title in every state; the state is in the text after it.
    sub = failed[0].error;
    button = { label: __("Retry", "bears-accessibility"), onClick: () => startCheck() };
  } else if (checkedAny && pending) {
    state = "changed";
    sub = sprintf(
      /* translators: %d: number of changed items */
      _n("%d change since the last check", "%d changes since the last check", pending, "bears-accessibility"),
      pending,
    );
    button = { label: __("Update", "bears-accessibility"), onClick: () => startCheck() };
  } else if (checkedAny) {
    // aiCount = every card with an AI badge, so the number matches the badges.
    state = "done";
    // "AI check · 3 suggestions found" – the result, not just "complete".
    sub = aiCount
      ? sprintf(
          _n("%d suggestion found", "%d suggestions found", aiCount, "bears-accessibility"),
          aiCount,
        )
      : __("No issues found", "bears-accessibility");
    // Results kept from an earlier editing session: say when that check ran.
    if (!runs.length) when = checkedAt(auditState.restoredAt);
    button = { label: __("Recheck", "bears-accessibility"), onClick: () => startCheck(true) };
  }

  // Nothing left to fix and the AI has not looked yet: invite to go further.
  if (promo && (state === "idle" || state === "busy")) {
    return (
      <div className="bears-ai-promo">
        <p className="bears-ai-promo__title">
          <span aria-hidden="true">{aiIcon}</span>
          {__("Take accessibility further", "bears-accessibility")}
        </p>
        <p>
          {__(
            "AI can check what rules cannot: whether headings and links are clear, and whether image descriptions are accurate.",
            "bears-accessibility",
          )}
        </p>
        <Button
          variant="primary"
          className="bears-ai-promo__button"
          onClick={state === "busy" ? undefined : () => startCheck()}
          isBusy={state === "busy"}
          aria-disabled={state === "busy" || undefined}
          __next40pxDefaultSize
        >
          {state === "busy" ? __("Checking…", "bears-accessibility") : __("Start AI check", "bears-accessibility")}
        </Button>
        {langNote && <p className="bears-ai-promo__lang">{langNote}</p>}
      </div>
    );
  }

  const icon =
    state === "busy" ? <Spinner /> : state === "done" ? <SeverityIcon severity="done" size={18} /> : aiIcon;

  return (
    <div className={`bears-step bears-step--meaning bears-aicheck bears-ai-state--${state}`}>
      <span className="bears-step__icon" aria-hidden="true">{icon}</span>
      <div className="bears-step__body">
        {/* One line, as tall as the paging row: "AI check ⓘ · Not checked yet",
            the button after it. Only an error message may take a second line.
            The date and the language note are in the ⓘ text. */}
        <span className="bears-ai-line">
          <span className="bears-ai-line__title">
            <strong>{title}</strong>
            <AiCheckInfo notes={[langNote, when]} />
          </span>
          <span className="bears-ai-line__sep" aria-hidden="true">·</span>
          <span className="screen-reader-text">: </span>
          <span className="bears-ai-line__state">{sub}</span>
        </span>
        {state === "busy" && (
          <span className="bears-ai-progress" aria-hidden="true">
            <span style={{ width: `${Math.max(8, Math.round((finished / total) * 100))}%` }} />
          </span>
        )}
      </div>
      {button && (
        <Button
          variant="secondary"
          size="compact"
          className="bears-ai-start"
          onClick={button.onClick}
          isBusy={!!button.busy}
          aria-disabled={button.busy || undefined}
        >
          {button.label}
        </Button>
      )}
    </div>
  );
};

/**
 * Step 2 when AI is not available. If an earlier AI check was stored for this
 * post, its results stay visible read-only (no new requests are made).
 */
export const MeaningUnavailable = ({ aiCount = 0 }) => {
  const auditState = useSelect((select) => select(STORE).getState(), []);
  const stored = Object.values(auditState.restored || {}).some((r) => Object.keys(r.checked || {}).length);
  const canSetUp = settings.ai.canManage && settings.ai.settingsUrl;
  // One line like the other states: "AI check · Not connected  [Set up]".
  const sub = stored
    ? aiCount
      ? sprintf(
          /* translators: %d: number of AI suggestions from the last check */
          _n("%d suggestion from the last check", "%d suggestions from the last check", aiCount, "bears-accessibility"),
          aiCount,
        )
      : __("No issues at the last check", "bears-accessibility")
    : settings.ai.reason === "no_provider"
      ? canSetUp
        ? __("Not connected", "bears-accessibility")
        : __("Not set up", "bears-accessibility")
      : __("Turned off", "bears-accessibility");
  return (
    <div className={`bears-step bears-step--meaning bears-aicheck ${stored ? `bears-step--${aiCount ? "found" : "ok"}` : "bears-step--off"}`}>
      <span className="bears-step__icon" aria-hidden="true">{aiIcon}</span>
      <div className="bears-step__body">
        <span className="bears-ai-line">
          <span className="bears-ai-line__title">
            <strong>{__("AI check", "bears-accessibility")}</strong>
            <AiCheckInfo />
          </span>
          <span className="bears-ai-line__sep" aria-hidden="true">·</span>
          <span className="screen-reader-text">: </span>
          <span className="bears-ai-line__state">{sub}</span>
        </span>
      </div>
      {canSetUp && (
        <Button variant="secondary" size="compact" className="bears-ai-start" href={settings.ai.settingsUrl}>
          {__("Set up", "bears-accessibility")}
        </Button>
      )}
    </div>
  );
};

export default AuditPanel;

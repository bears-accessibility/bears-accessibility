/**
 * Step 2 of the status: "Meaning" (AI) check. Runs the batch audits on
 * explicit request (or on save, if enabled in Settings → BEARS).
 *
 * Request budget per click: at most ONE request per audit type (4 in total),
 * and only for items that changed since the last successful check.
 */
import { __, _n, sprintf } from "@wordpress/i18n";
import { speak } from "@wordpress/a11y";
import { Button, Spinner } from "@wordpress/components";
import { useEffect, useMemo, useRef } from "@wordpress/element";
import { useDispatch, useSelect } from "@wordpress/data";
import { getFreshResult, STORE } from "./store";
import { buildSnapshot, isChecked, saveSnapshot } from "./persist";
import { IMAGE_BLOCKS } from "../core/registerExtensions";
import { imageKey } from "../rules/image/imageContext";
import { AUDITS, auditPayload, collectLanguageItems } from "./collectors";
import { runAiTask, describeError } from "../ai/client";
import { aiIcon } from "../ai/AiButton";
import SeverityIcon from "../SeverityIcon";
import { settings } from "../core/settings";


/** Items and content hashes of every audit for the current document. */
const collectAll = (doc) =>
  Object.fromEntries(
    Object.keys(AUDITS).map((key) => [
      key,
      key === "language"
        ? collectLanguageItems(doc, settings.ai.thoroughLanguage ? "deep" : "candidates")
        : AUDITS[key].collect(doc),
    ]),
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
  const { setRun, setResults } = useDispatch(STORE);
  const auditState = useSelect((select) => select(STORE).getState(), []);
  const collected = useMemo(() => collectAll(doc), [doc]);

  // force: "Check again" re-sends every item (e.g. after the admin language
  // changed); otherwise only changed items are sent.
  const runOne = async (key, force = false) => {
    const audit = AUDITS[key];
    const { items, hashes } = collectAll(doc)[key];

    const prev = auditState.runs[key] || {};
    const prevChecked = prev.checked || {};

    // Incremental: skip items already checked with identical content – in this
    // session or in the stored earlier check (matched by content hash).
    const changed = force ? items : items.filter((it) => !isChecked(auditState, key, it.id, hashes[it.id]));
    const keepResults = {};
    for (const it of items) {
      const entry = getFreshResult({ ...auditState, dismissed: {} }, key, it.id, hashes[it.id]);
      if (entry) keepResults[it.id] = entry;
    }

    if (!changed.length) {
      setRun(key, { status: "done", error: null, sent: 0, total: items.length, checked: hashes });
      setResults(key, keepResults);
      return;
    }

    setRun(key, { status: "running", error: null, retry: 0 });
    try {
      // "Check again": a real new answer, not the remembered one.
      const payload = force ? { ...auditPayload(doc, changed), fresh: true } : auditPayload(doc, changed);
      const result = await runAiTask(audit.task, payload, {
        onRetry: (n) => setRun(key, { retry: n }),
        force,
      });
      const fresh = Object.fromEntries(
        Object.entries(result.items || {}).map(([id, value]) => [
          id,
          Array.isArray(value) ? { spans: value, hash: hashes[id] } : { ...value, hash: hashes[id] },
        ]),
      );
      setResults(key, { ...keepResults, ...fresh });
      setRun(key, {
        status: "done",
        error: null,
        sent: changed.length,
        total: items.length,
        ms: result._ms,
        cached: !!result._cached,
        checked: { ...prevChecked, ...Object.fromEntries(changed.map((it) => [it.id, hashes[it.id]])) },
      });
    } catch (error) {
      setRun(key, { status: "error", error: describeError(error) });
    }
  };

  // Announced once when the check ends (the panel is not a live region, so
  // content edits do not make it speak).
  const runAll = (force = false) =>
    Promise.all(Object.keys(AUDITS).map((key) => runOne(key, force === true))).then(() =>
      speak(__("The AI check has finished.", "bears-accessibility"), "polite"),
    );

  // Started by the user: say so (the button keeps the focus while it runs).
  const startCheck = (force = false) => {
    speak(__("Checking content…", "bears-accessibility"), "polite");
    runAll(force);
  };

  // Optional (Settings → BEARS): run the meaning check whenever the post is saved.
  const { isSaving, isAutosaving } = useSelect((select) => ({
    isSaving: select("core/editor").isSavingPost(),
    isAutosaving: select("core/editor").isAutosavingPost(),
  }), []);
  const wasSaving = useRef(false);
  useEffect(() => {
    if (settings.ai.autoCheckOnSave && isSaving && !isAutosaving && !wasSaving.current) {
      runAll();
    }
    wasSaving.current = isSaving;
  }, [isSaving, isAutosaving]);

  const runs = Object.keys(AUDITS).map((key) => auditState.runs[key]).filter(Boolean);
  const restoredAny = Object.values(auditState.restored || {}).some((r) => Object.keys(r.checked || {}).length);
  const checkedAny = runs.length > 0 || restoredAny;

  // Items added or changed since the last check (this session or stored).
  const pending = Object.entries(collected).reduce(
    (n, [key, { items, hashes }]) => n + items.filter((it) => !isChecked(auditState, key, it.id, hashes[it.id])).length,
    0,
  );

  // Keep the results for the next editor load (only once this session did something).
  const initialDismissed = useRef(Object.keys(auditState.dismissed || {}).length);
  useEffect(() => {
    const touched =
      runs.some((r) => r.status === "done") ||
      Object.keys(auditState.results?.images || {}).length > 0 ||
      Object.keys(auditState.dismissed || {}).length !== initialDismissed.current;
    if (touched) {
      const imageKeys = doc.allBlocks.filter((b) => IMAGE_BLOCKS.includes(b.name)).map((b) => imageKey(b, doc));
      saveSnapshot(buildSnapshot(auditState, collected, imageKeys));
    }
  }, [auditState, collected]);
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
    title = __("The AI check failed", "bears-accessibility");
    sub = failed[0].error;
    button = { label: __("Retry", "bears-accessibility"), onClick: () => startCheck() };
  } else if (checkedAny && pending) {
    state = "changed";
    sub = sprintf(
      /* translators: %d: number of changed items */
      _n("%d change since the last check", "%d changes since the last check", pending, "bears-accessibility"),
      pending,
    );
    button = { label: __("Check changes", "bears-accessibility"), onClick: () => startCheck() };
  } else if (checkedAny) {
    // aiCount = every card with an AI badge, so the number matches the badges.
    state = "done";
    title = __("AI check complete", "bears-accessibility");
    sub = aiCount
      ? sprintf(_n("%d suggestion found", "%d suggestions found", aiCount, "bears-accessibility"), aiCount)
      : __("No issues found", "bears-accessibility");
    // Results kept from an earlier editing session: say when that check ran.
    if (!runs.length) when = checkedAt(settings.auditCache?.savedAt);
    button = { label: __("Check again", "bears-accessibility"), onClick: () => startCheck(true) };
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
            "AI can check what rules cannot: whether headings, links and images are clear in this context.",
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
    state === "busy" ? <Spinner /> : state === "done" ? <SeverityIcon severity="done" size={22} /> : aiIcon;

  return (
    <div className={`bears-step bears-step--meaning bears-ai-state--${state}`}>
      <span className="bears-step__icon" aria-hidden="true">{icon}</span>
      <div className="bears-step__body">
        <strong>{title}</strong>
        <span>{sub}</span>
        {when && <span>{when}</span>}
        {/* Own line, only when content and interface languages differ. */}
        {langNote && state !== "busy" && state !== "failed" && <span>{langNote}</span>}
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
  const offText =
    settings.ai.reason === "no_provider"
      ? __("No AI provider is connected.", "bears-accessibility")
      : __("AI is turned off.", "bears-accessibility");
  return (
  <div className={`bears-step bears-step--meaning ${stored ? `bears-step--${aiCount ? "found" : "ok"}` : "bears-step--off"}`}>
    <span className="bears-step__icon" aria-hidden="true">{aiIcon}</span>
    <div className="bears-step__body">
      <strong>
        {stored
          ? aiCount
            ? sprintf(
                _n(
                  "AI check: %d suggestion (last check)",
                  "AI check: %d suggestions (last check)",
                  aiCount,
                  "bears-accessibility",
                ),
                aiCount,
              )
            : __("AI check: no issues at the last check", "bears-accessibility")
          : __("AI check: not available", "bears-accessibility")}
      </strong>
      <span>
        {offText}
        {stored && ` ${__("These are the results of the last AI check; no new checks are made.", "bears-accessibility")}`}
        {settings.ai.canManage && settings.ai.settingsUrl && (
          <>
            {" "}
            <a href={settings.ai.settingsUrl}>{__("Settings", "bears-accessibility")}</a>
          </>
        )}
      </span>
    </div>
  </div>
  );
};

export default AuditPanel;

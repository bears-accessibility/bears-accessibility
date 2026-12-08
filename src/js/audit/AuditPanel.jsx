/**
 * Step 2 of the status: "Meaning" (AI) check. Runs the batch audits on
 * explicit request (or on save, if enabled in Settings → BEARS).
 *
 * Request budget per click: at most ONE request per audit type (4 in total),
 * and only for items that changed since the last successful check.
 */
import { __, _n, sprintf } from "@wordpress/i18n";
import { Button, Spinner } from "@wordpress/components";
import { useEffect, useMemo, useRef } from "@wordpress/element";
import { useDispatch, useSelect } from "@wordpress/data";
import { getFreshResult, STORE } from "./store";
import { buildSnapshot, isChecked, saveSnapshot } from "./persist";
import { IMAGE_BLOCKS } from "../core/registerExtensions";
import { imageKey } from "../rules/image/imageContext";
import { AUDITS, auditPayload, collectLanguageItems } from "./collectors";
import { runAiTask, describeError } from "../ai/client";
import AiButton from "../ai/AiButton";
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

const AuditPanel = ({ doc, aiCount = 0 }) => {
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
      const result = await runAiTask(audit.task, auditPayload(doc, changed), {
        onRetry: (n) => setRun(key, { retry: n }),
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

  const runAll = (force = false) => Promise.all(Object.keys(AUDITS).map((key) => runOne(key, force === true)));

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

  let title;
  let sub;
  let tone = "pending";
  let action = null;

  if (busy) {
    title = __("Meaning: checking…", "bears-accessibility");
    sub = retrying
      ? __("The AI service is busy, retrying…", "bears-accessibility")
      : __("Headings, links, language and tables are being checked by AI.", "bears-accessibility");
    action = <Spinner />;
  } else if (failed.length) {
    tone = "failed";
    title = __("Meaning: the check failed", "bears-accessibility");
    sub = failed[0].error;
    action = (
      <Button variant="link" onClick={runAll}>
        {__("Retry", "bears-accessibility")}
      </Button>
    );
  } else if (checkedAny && pending) {
    title = sprintf(
      /* translators: %d: number of changed items */
      _n("Meaning: %d change since the last check", "Meaning: %d changes since the last check", pending, "bears-accessibility"),
      pending,
    );
    sub = __("The unchanged parts keep their earlier AI results.", "bears-accessibility");
    action = (
      <Button variant="link" onClick={runAll}>
        {__("Check changes", "bears-accessibility")}
      </Button>
    );
  } else if (checkedAny) {
    // AI verdicts on links and tables are shown on the structure cards, not as
    // separate suggestions – count them, so the summary does not say "no issues".
    const onCards = ["links", "tables"].reduce(
      (n, audit) =>
        n +
        collected[audit].items.filter((it) => getFreshResult(auditState, audit, it.id, collected[audit].hashes[it.id]))
          .length,
      0,
    );
    tone = aiCount || onCards ? "found" : "ok";
    if (aiCount) {
      title = sprintf(_n("Meaning: %d suggestion", "Meaning: %d suggestions", aiCount, "bears-accessibility"), aiCount);
    } else if (onCards) {
      title = __("Meaning: checked", "bears-accessibility");
    } else {
      title = __("Meaning: no issues found", "bears-accessibility");
    }
    sub = onCards
      ? sprintf(
          /* translators: %d: number of issues */
          _n(
            "Checked by AI. Its advice on %d issue is shown on the card.",
            "Checked by AI. Its advice on %d issues is shown on the cards.",
            onCards,
            "bears-accessibility",
          ),
          onCards,
        )
      : __("Checked by AI.", "bears-accessibility");
    if (!runs.length) {
      // Results come from the stored earlier check: say so.
      sub = onCards
        ? sprintf(
            /* translators: %d: number of issues */
            _n(
              "Results of the last AI check; the content has not changed since. Its advice on %d issue is shown on the card.",
              "Results of the last AI check; the content has not changed since. Its advice on %d issues is shown on the cards.",
              onCards,
              "bears-accessibility",
            ),
            onCards,
          )
        : __("Results of the last AI check; the content has not changed since.", "bears-accessibility");
    }
    action = (
      <Button variant="link" onClick={() => runAll(true)}>
        {__("Check again", "bears-accessibility")}
      </Button>
    );
  } else {
    title = __("Meaning: not checked yet", "bears-accessibility");
    sub = __("Are headings, links and image texts clear? This needs AI.", "bears-accessibility");
  }

  return (
    <div className={`bears-step bears-step--meaning bears-step--${tone}`} aria-live="polite">
      <span className="bears-step__num" aria-hidden="true">2</span>
      <div className="bears-step__body">
        <strong>{title}</strong>
        <span>
          {sub}
          {action && checkedAny && <> {action}</>}
        </span>
        {!checkedAny && !busy && (
          <AiButton onClick={runAll}>{__("Check meaning with AI", "bears-accessibility")}</AiButton>
        )}
        {busy && !checkedAny && action}
      </div>
    </div>
  );
};

/** Step 2 when AI is not available. */
export const MeaningUnavailable = () => (
  <div className="bears-step bears-step--meaning bears-step--off">
    <span className="bears-step__num" aria-hidden="true">2</span>
    <div className="bears-step__body">
      <strong>{__("Meaning: not checked", "bears-accessibility")}</strong>
      <span>
        {settings.ai.reason === "no_provider"
          ? __("No AI provider is connected.", "bears-accessibility")
          : __("AI is turned off.", "bears-accessibility")}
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

export default AuditPanel;

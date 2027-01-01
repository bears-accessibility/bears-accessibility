/**
 * Runs the batch AI audits. Used by the AI check button (AuditPanel) and by
 * the check on save (AuditKeeper), which must work with the sidebar closed.
 *
 * Request budget per click: one request per audit type (more only when there
 * are more items than one request may carry), and only for items that changed
 * since the last successful check.
 */
import { speak } from "@wordpress/a11y";
import { __ } from "@wordpress/i18n";
import { dispatch, select } from "@wordpress/data";
import { getFreshResult, STORE } from "./store";
import { isChecked } from "./persist";
import { collectLanguageItems } from "./collectors";
import { AUDITS, auditPayload } from "./audits";
import { runAiTask, describeError } from "../ai/client";
import { settings } from "../core/settings";

/** Items and content hashes of every audit for the current document. */
export const collectAll = (doc) =>
  Object.fromEntries(
    Object.keys(AUDITS).map((key) => [
      key,
      key === "language"
        ? collectLanguageItems(doc, settings.ai.thoroughLanguage ? "deep" : "candidates")
        : AUDITS[key].collect(doc),
    ]),
  );

/** "id#2" → "id" (see AUDITS.language.parts). */
const baseId = (id) => String(id).replace(/#\d+$/, "");

// force: "Check again" re-sends every item (e.g. after the admin language
// changed); otherwise only changed items are sent.
const runOne = async (doc, key, force) => {
  const audit = AUDITS[key];
  const { items, hashes } = collectAll(doc)[key];
  const { setRun, setResults, forget } = dispatch(STORE);
  const auditState = select(STORE).getState();

  const prevChecked = auditState.runs[key]?.checked || {};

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
  // Long texts are sent in parts; their answers are put together again.
  const parts = audit.parts ? changed.flatMap(audit.parts) : changed;
  const answers = {};
  const answered = new Set();
  const totals = { ms: 0, cached: true };
  const save = () => {
    const fresh = Object.fromEntries(
      Object.entries(answers)
        .filter(([id]) => answered.has(id))
        .map(([id, value]) => [
          id,
          Array.isArray(value) ? { spans: value, hash: hashes[id] } : { ...value, hash: hashes[id] },
        ]),
    );
    // A new answer replaces the old one, also when it reports nothing.
    forget(key, [...answered].map((id) => hashes[id]));
    const kept = Object.fromEntries(Object.entries(keepResults).filter(([id]) => !answered.has(id)));
    setResults(key, { ...kept, ...fresh });
    return { ...prevChecked, ...Object.fromEntries([...answered].map((id) => [id, hashes[id]])) };
  };
  try {
    // No more items per request than the server takes (see Audit_Task).
    const size = audit.batch;
    for (let i = 0; i < parts.length; i += size) {
      const part = parts.slice(i, i + size);
      // "Check again": a real new answer, not the remembered one.
      const payload = force ? { ...auditPayload(doc, part), fresh: true } : auditPayload(doc, part);
      const answer = await runAiTask(audit.task, payload, {
        onRetry: (n) => setRun(key, { retry: n }),
        force,
      });
      for (const [id, value] of Object.entries(answer.items || {})) {
        const base = baseId(id);
        answers[base] = Array.isArray(value) ? [...(answers[base] || []), ...value] : value;
      }
      // An item is done when all its parts were sent.
      const rest = new Set(parts.slice(i + size).map((p) => baseId(p.id)));
      part.map((p) => baseId(p.id)).forEach((id) => !rest.has(id) && answered.add(id));
      totals.ms += answer._ms || 0;
      totals.cached = totals.cached && !!answer._cached;
    }
    const checked = save();
    setRun(key, {
      status: "done",
      error: null,
      sent: changed.length,
      total: items.length,
      ms: totals.ms,
      cached: totals.cached,
      checked,
    });
  } catch (error) {
    // What the earlier requests answered stays.
    const checked = save();
    setRun(key, { status: "error", error: describeError(error), checked });
  }
};

const isRunning = () => Object.values(select(STORE).getState().runs || {}).some((r) => r.status === "running");

// Announced once when the check ends (the panel is not a live region, so
// content edits do not make it speak).
export const runAudits = (doc, { force = false } = {}) => {
  if (isRunning()) return Promise.resolve();
  return Promise.all(Object.keys(AUDITS).map((key) => runOne(doc, key, force))).then(() =>
    speak(__("The AI check has finished.", "bears-accessibility"), "polite"),
  );
};

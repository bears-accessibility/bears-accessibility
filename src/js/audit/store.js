/**
 * Results of the batch AI audits (links, headings, language, tables).
 *
 * Every result is stored with the content hash of the item at audit time.
 * Rules only show results whose hash still matches the current content, so an
 * edited heading / link never shows a stale suggestion.
 */
import { createReduxStore, register } from "@wordpress/data";
import { settings } from "../core/settings";
import { dismissedFromCache, restoredFromCache } from "./persist";
import { emitMarked } from "../core/markEvents";

export const STORE = "bears-accessibility/audit";

const DEFAULT_STATE = {
  // What the results belong to, and whether its stored ones have arrived:
  // nothing is saved before that, so a switch cannot overwrite them.
  entity: String(settings.postId || ""),
  ready: !!settings.postId,
  runs: {},
  results: {},
  // From the last stored check of this post (by content hash), see persist.js.
  restored: restoredFromCache(settings.auditCache),
  restoredAt: settings.auditCache?.savedAt || 0,
  dismissed: dismissedFromCache(settings.auditCache),
};

const reducer = (state = DEFAULT_STATE, action) => {
  switch (action.type) {
    case "SET_RUN":
      return {
        ...state,
        runs: { ...state.runs, [action.audit]: { ...state.runs[action.audit], ...action.run } },
      };
    case "SET_RESULTS":
      return {
        ...state,
        results: { ...state.results, [action.audit]: action.results },
      };
    case "FORGET": {
      // Checked again: the answer of the stored earlier check is replaced.
      const stored = state.restored?.[action.audit];
      if (!stored) return state;
      const results = { ...stored.results };
      action.hashes.forEach((h) => delete results[h]);
      return { ...state, restored: { ...state.restored, [action.audit]: { ...stored, results } } };
    }
    case "SET_IMAGE_RESULT":
      // Alt-text suggestions are per image, keyed by image + context hash (not clientId).
      return {
        ...state,
        results: { ...state.results, images: { ...(state.results.images || {}), [action.key]: action.result } },
      };
    case "OPEN_ENTITY":
      return { ...DEFAULT_STATE, entity: action.entity, ready: false, restored: {}, restoredAt: 0, dismissed: {} };
    case "RESTORE_ENTITY":
      return {
        ...state,
        ready: true,
        restored: restoredFromCache(action.cache),
        restoredAt: action.cache?.savedAt || 0,
        dismissed: dismissedFromCache({ dismissed: action.dismissed }),
      };
    case "SET_DISMISSED":
      return { ...state, dismissed: action.dismissed };
    case "DISMISS":
      // The value is a short label (what was marked) for the "not a problem" list.
      return { ...state, dismissed: { ...state.dismissed, [action.key]: action.label || true } };
    case "UNDISMISS": {
      const dismissed = { ...state.dismissed };
      delete dismissed[action.key];
      return { ...state, dismissed };
    }
    default:
      return state;
  }
};

const actions = {
  setRun: (audit, run) => ({ type: "SET_RUN", audit, run }),
  setResults: (audit, results) => ({ type: "SET_RESULTS", audit, results }),
  forget: (audit, hashes) => ({ type: "FORGET", audit, hashes }),
  dismiss: (key, label) => {
    emitMarked(); // not counted as fixed
    return { type: "DISMISS", key, label };
  },
  undismiss: (key) => ({ type: "UNDISMISS", key }),
  /** Another post or template was opened in the site editor. */
  openEntity: (entity) => ({ type: "OPEN_ENTITY", entity: String(entity) }),
  restoreEntity: (cache, dismissed) => ({ type: "RESTORE_ENTITY", cache, dismissed }),
  setImageResult: (key, result) => ({ type: "SET_IMAGE_RESULT", key, result }),
};

const selectors = {
  getRun: (state, audit) => state.runs[audit] || { status: "idle" },
  getState: (state) => state,
};

export const store = createReduxStore(STORE, { reducer, actions, selectors });
register(store);

/**
 * Result for an item if it is still valid for the current content: from this
 * session's check, or else from the stored earlier check (matched by hash).
 */
export const getFreshResult = (auditState, audit, id, currentHash) => {
  let entry = auditState?.results?.[audit]?.[id];
  if (!entry || entry.hash !== currentHash) {
    const stored = auditState?.restored?.[audit]?.results?.[currentHash];
    entry = stored ? { ...stored, hash: currentHash } : null;
  }
  if (!entry) return null;
  if (auditState.dismissed?.[dismissKey(audit, id, currentHash)]) return null;
  return entry;
};

/**
 * Dismissal key that survives a reload: ids start with the block clientId
 * (new on every load), so only the part after the first "|" is kept.
 */
/** Stored alt-text suggestion for an image (this session, or the stored earlier one). */
export const getImageResult = (auditState, key) =>
  auditState?.results?.images?.[key] || auditState?.restored?.images?.results?.[key] || null;

export const dismissKey = (audit, id, currentHash) => {
  const s = String(id);
  const stable = s.includes("|") ? s.slice(s.indexOf("|") + 1) : "";
  return `${audit}:${currentHash}:${stable}`;
};

/**
 * Label kept with an AI dismissal: the card title and the content it was
 * about, so the Done list can show what was dismissed ("Title\u001ftext").
 */
export const TITLE_SEP = "\u001f";
export const dismissLabel = (title, text) => `${(title || "").replace(/\.\s*$/, "")}${TITLE_SEP}${text || ""}`;

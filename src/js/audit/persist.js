/**
 * Keeps the meaning-check (AI) results of a post across editor reloads.
 *
 * Block clientIds change on every load, so nothing is stored by id: results,
 * "already checked" marks and dismissals are keyed by the CONTENT HASH of the
 * item. After a reload an unchanged link / heading / table / paragraph finds
 * its old result by hash; a changed one simply has none and is checked again.
 *
 * Stored as post meta through a REST call (no revision, the post is not
 * marked as changed). Format:
 *   { audits: { links: { checked: [hash…], results: { hash: result } }, … },
 *     dismissed: [ "links:hash:suffix", … ] }
 */
import apiFetch from "@wordpress/api-fetch";
import { settings } from "../core/settings";
import { entityMarksPath } from "../core/entity";

/**
 * The "reason" of a result is written in the admin language of whoever ran the
 * check. When the stored check was made in another admin language, the reason
 * is dropped (suggestions are in the content language and stay valid).
 */
const withoutReasons = (results) =>
  Object.fromEntries(
    Object.entries(results).map(([h, r]) => {
      if (!r || typeof r !== "object") return [h, r];
      const { reason: _drop, ...rest } = r;
      return [h, rest];
    }),
  );

/** Restored state from what PHP printed into the page. */
export const restoredFromCache = (cache, uiLang = settings.lang?.ui || "") => {
  const out = {};
  const sameUi = (cache?.ui || "") === uiLang;
  for (const [audit, data] of Object.entries(cache?.audits || {})) {
    const results = data?.results && typeof data.results === "object" ? data.results : {};
    out[audit] = {
      checked: Object.fromEntries((data?.checked || []).map((h) => [h, true])),
      results: sameUi ? results : withoutReasons(results),
    };
  }
  return out;
};

/** Stored as "key|||label" (label optional, for the "not a problem" list). */
export const dismissedFromCache = (cache) =>
  Object.fromEntries(
    (cache?.dismissed || []).map((entry) => {
      const i = entry.indexOf("|||");
      return i < 0 ? [entry, true] : [entry.slice(0, i), entry.slice(i + 3) || true];
    }),
  );

/** Was this item (by hash) checked in this session or in a stored earlier check? */
export const isChecked = (state, audit, id, hash) =>
  state.runs?.[audit]?.checked?.[id] === hash || !!state.restored?.[audit]?.checked?.[hash];

/**
 * Snapshot of the current state for the items that exist now.
 * @param {Object} state     audit store state
 * @param {Object} collected { [audit]: { items, hashes } } for the current document
 */
export const buildSnapshot = (state, collected, imageKeys = []) => {
  const audits = {};
  const current = new Set();
  for (const [audit, { items, hashes }] of Object.entries(collected)) {
    const checked = [];
    const results = {};
    for (const it of items) {
      const h = hashes[it.id];
      current.add(h);
      if (isChecked(state, audit, it.id, h)) checked.push(h);
      const live = state.results?.[audit]?.[it.id];
      const entry = live && live.hash === h ? live : state.restored?.[audit]?.results?.[h];
      if (entry) {
        const { hash: _drop, ...rest } = entry;
        results[h] = rest;
      }
    }
    audits[audit] = { checked: [...new Set(checked)], results };
  }
  // Alt-text suggestions of the images that are still in the post.
  const images = {};
  for (const key of imageKeys) {
    const entry = state.results?.images?.[key] || state.restored?.images?.results?.[key];
    if (entry) images[key] = entry;
  }
  if (Object.keys(images).length) audits.images = { checked: [], results: images };

  // Keep dismissals of items that still exist ("page-language" is not an audit run: keep it).
  const dismissed = Object.keys(state.dismissed || {})
    .filter((key) => {
      const [audit, h] = key.split(":");
      return audit === "page-language" || current.has(h);
    })
    .map((key) => (typeof state.dismissed[key] === "string" ? `${key}|||${state.dismissed[key].slice(0, 120)}` : key));
  return { audits, dismissed, ui: settings.lang?.ui || "" };
};

const timers = new Map();
const lastSent = new Map();

/**
 * Debounced save for a post (ID) or a template ("theme//slug"); skips
 * identical snapshots.
 */
export const saveSnapshot = (entity, snapshot) => {
  if (!entity) return;
  const body = JSON.stringify(snapshot);
  if (body === lastSent.get(entity)) return;
  clearTimeout(timers.get(entity)); // per entity: a switch must not drop a save
  timers.set(
    entity,
    setTimeout(() => {
      lastSent.set(entity, body);
      apiFetch(
        /^\d+$/.test(entity)
          ? { path: `/${settings.ai.namespace}/audit-cache/${entity}`, method: "POST", data: snapshot }
          : { path: entityMarksPath(entity), method: "POST", data: { audit: snapshot } },
      ).catch(() => {
        lastSent.delete(entity); // Best effort: try again with the next change.
      });
    }, 1500),
  );
};

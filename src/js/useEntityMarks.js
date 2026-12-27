/**
 * Keeps the "Fix later" and "not a problem" marks in step with what is being
 * edited. The site editor switches between templates and pages without a page
 * load, so their marks are fetched (and dismissals saved) here.
 */
import apiFetch from "@wordpress/api-fetch";
import { useDispatch, useSelect } from "@wordpress/data";
import { useEffect, useRef } from "@wordpress/element";
import { STORE as AUDIT_STORE } from "./audit/store";
import { dismissedFromCache } from "./audit/persist";
import { entityMarksPath, isLoadedPost } from "./core/entity";
import { replacePostponed } from "./core/postponed";
import { replaceReviewed } from "./core/reviewed";

const toEntries = (dismissed) =>
  Object.entries(dismissed || {}).map(([key, label]) =>
    typeof label === "string" ? `${key}|||${label.slice(0, 120)}` : key,
  );

export const useEntityMarks = () => {
  const id = useSelect((select) => select("core/editor").getCurrentPostId?.(), []);
  const dismissed = useSelect((select) => select(AUDIT_STORE).getState().dismissed, []);
  const { openEntity, restoreEntity } = useDispatch(AUDIT_STORE);
  const loaded = useRef(null); // { id, dismissed: JSON of what the server has }
  const switched = useRef(false);

  useEffect(() => {
    if (!id) return undefined;
    let cancelled = false;
    const show = (marks) => {
      replaceReviewed(marks.reviewed);
      replacePostponed(marks.postponed);
    };
    loaded.current = null;
    // First view of the post the page was opened with: already in place.
    if (!switched.current && isLoadedPost(id)) return undefined;
    // Always ask the server after a switch: the page-load copy may be old.
    switched.current = true;
    show({});
    openEntity(id);
    apiFetch({ path: entityMarksPath(id) })
      .then((marks) => {
        if (cancelled) return;
        show(marks || {});
        restoreEntity(marks?.audit || null, marks?.dismissed || []);
        loaded.current = { id, dismissed: JSON.stringify(toEntries(dismissedFromCache(marks))) };
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [id]);

  // Dismissals: the loaded post saves them with its AI results (audit/persist).
  useEffect(() => {
    const state = loaded.current;
    if (!state || state.id !== id) return;
    const entries = toEntries(dismissed);
    const json = JSON.stringify(entries);
    if (json === state.dismissed) return;
    state.dismissed = json;
    apiFetch({ path: entityMarksPath(id), method: "POST", data: { dismissed: entries } }).catch(() => {});
  }, [dismissed]);

  return id;
};

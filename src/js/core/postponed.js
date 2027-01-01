/**
 * "Fix later" marks. Kept in post meta (saved at once, no "unsaved changes",
 * shared by everyone who edits the post), keyed by CONTENT: rule + the block's
 * fingerprint. When the block changes, the mark no longer matches and the
 * issue is back in the queue.
 */
import apiFetch from "@wordpress/api-fetch";
import { useEffect, useState } from "@wordpress/element";
import { settings } from "./settings";
import { entityId, entityMarksPath, isLoadedPost } from "./entity";
import { blockFingerprint } from "./registerExtensions";

let marks = new Set(Array.isArray(settings.postponed) ? settings.postponed : []);
const listeners = new Set();
const emit = () => listeners.forEach((fn) => fn());

const contentKeyOf = (problem) => {
  const id = problem.block?.clientId || "";
  const base = (id ? problem.key.split(id).join("") : problem.key).slice(0, 120);
  return `${base}|${problem.block ? blockFingerprint(problem.block) : "doc"}`;
};

/** Stable key of a problem: its key without the (per-load) block id + the block content. */
export const postponeKey = (problem) => (problem.twin ? `${contentKeyOf(problem)}#${problem.twin}` : contentKeyOf(problem));

/** Numbers the problems of identical blocks (in page order), so each can be postponed alone. */
export const numberTwins = (problems) => {
  const seen = new Map();
  for (const problem of problems) {
    const key = contentKeyOf(problem);
    const n = seen.get(key) || 0;
    if (n) problem.twin = n;
    seen.set(key, n + 1);
  }
  return problems;
};

export const isPostponed = (problem) => marks.has(postponeKey(problem));

const timers = new Map();
const save = () => {
  const id = entityId();
  if (!id) return;
  const data = { marks: [...marks].slice(-300) }; // newest last; old, unmatched marks fall off
  clearTimeout(timers.get(id)); // per entity: switching templates must not drop a save
  timers.set(
    id,
    setTimeout(() => {
      apiFetch({
        path: isLoadedPost(id) ? `/${settings.ai.namespace}/postponed/${id}` : entityMarksPath(id),
        method: "POST",
        data: isLoadedPost(id) ? data : { postponed: data.marks },
      }).catch(() => {}); // Best effort; kept in memory for this session anyway.
    }, 800),
  );
};

/** Replaces the marks when another post or template is opened. */
export const replacePostponed = (list) => {
  marks = new Set(Array.isArray(list) ? list : []);
  emit();
};

export const postpone = (problem) => {
  marks = new Set([...marks, postponeKey(problem)]);
  emit();
  save();
};

/** Bring back one problem, or all when none is given. */
export const resumePostponed = (problem = null) => {
  if (problem) {
    const k = postponeKey(problem);
    marks = new Set([...marks].filter((m) => m !== k));
  } else {
    marks = new Set();
  }
  emit();
  save();
};

/** Re-render when the marks change. */
export const usePostponed = () => {
  const [, tick] = useState(0);
  useEffect(() => {
    const fn = () => tick((n) => n + 1);
    listeners.add(fn);
    return () => listeners.delete(fn);
  }, []);
  return marks;
};

/**
 * "Fix later" marks. Kept in post meta (saved at once, no "unsaved changes",
 * shared by everyone who edits the post), keyed by CONTENT: rule + the block's
 * fingerprint. When the block changes, the mark no longer matches and the
 * issue is back in the queue.
 */
import apiFetch from "@wordpress/api-fetch";
import { select } from "@wordpress/data";
import { useEffect, useState } from "@wordpress/element";
import { settings } from "./settings";
import { blockFingerprint } from "./registerExtensions";

let marks = new Set(Array.isArray(settings.postponed) ? settings.postponed : []);
const listeners = new Set();
const emit = () => listeners.forEach((fn) => fn());

/** Stable key of a problem: its key without the (per-load) block id + the block content. */
export const postponeKey = (problem) => {
  const id = problem.block?.clientId || "";
  const base = (id ? problem.key.split(id).join("") : problem.key).slice(0, 120);
  return `${base}|${problem.block ? blockFingerprint(problem.block) : "doc"}`;
};

export const isPostponed = (problem) => marks.has(postponeKey(problem));

let timer = null;
const save = () => {
  const postId = settings.postId || select("core/editor")?.getCurrentPostId?.();
  if (!postId) return;
  clearTimeout(timer);
  timer = setTimeout(() => {
    apiFetch({
      path: `/${settings.ai.namespace}/postponed/${postId}`,
      method: "POST",
      data: { marks: [...marks].slice(-300) }, // newest last; old, unmatched marks fall off
    }).catch(() => {}); // Best effort; kept in memory for this session anyway.
  }, 800);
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

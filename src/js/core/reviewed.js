/**
 * "This is not a problem here" for rule-based checks.
 *
 * Since 1.3.1 the mark is kept in post meta (`_bears_reviewed`), saved at
 * once: it is a decision, not a content change, so it must not need the
 * Save button. Key: "Rule:fingerprint" (the block's content hash) – when the
 * block changes, the mark no longer matches and the issue is checked again.
 *
 * Marks written by 1.3.0 into the block itself (hidden block attribute) are
 * still read, so nothing is lost; "Show again" removes both.
 */
import apiFetch from "@wordpress/api-fetch";
import { useEffect, useState } from "@wordpress/element";
import { settings } from "./settings";
import { entityId, entityMarksPath, isLoadedPost } from "./entity";
import { blockFingerprint, REVIEWED_ATTR } from "./registerExtensions";

let marks = new Set(Array.isArray(settings.reviewed) ? settings.reviewed : []);
let version = 0;
const listeners = new Set();
const emit = () => {
  version += 1;
  listeners.forEach((fn) => fn());
};

const keyOf = (block, ruleId) => `${ruleId}:${blockFingerprint(block)}`;
const blockMarks = (block) => {
  const v = block?.attributes?.[REVIEWED_ATTR];
  return Array.isArray(v) ? v : [];
};

const timers = new Map();
const save = () => {
  const id = entityId();
  if (!id) return;
  const data = { marks: [...marks].slice(-500) }; // newest last; old, unmatched marks fall off
  clearTimeout(timers.get(id)); // per entity: switching templates must not drop a save
  timers.set(
    id,
    setTimeout(() => {
      apiFetch({
        path: isLoadedPost(id) ? `/${settings.ai.namespace}/reviewed/${id}` : entityMarksPath(id),
        method: "POST",
        data: isLoadedPost(id) ? data : { reviewed: data.marks },
      }).catch(() => {}); // Best effort; kept in memory for this session anyway.
    }, 600),
  );
};

/** Replaces the marks when another post or template is opened. */
export const replaceReviewed = (list) => {
  marks = new Set(Array.isArray(list) ? list : []);
  emit();
};

/** Is this rule marked "not a problem" for this exact block content? */
export const isReviewed = (block, ruleId) => {
  if (!block) return false;
  const key = keyOf(block, ruleId);
  return marks.has(key) || blockMarks(block).includes(key);
};

/** Rule IDs marked "not a problem" on this block that are still valid. */
export const reviewedRules = (block) => {
  const fp = blockFingerprint(block);
  const rules = new Set();
  for (const m of [...marks, ...blockMarks(block)]) {
    if (m.endsWith(`:${fp}`)) rules.add(m.slice(0, m.lastIndexOf(":")));
  }
  return [...rules];
};

export const markReviewed = (block, ruleId) => {
  marks = new Set([...marks, keyOf(block, ruleId)]);
  emit();
  save();
};

/**
 * "Show again". Returns block attributes to write when an old (1.3.0) mark
 * lives in the block itself, otherwise null.
 */
export const unmarkReviewed = (block, ruleId) => {
  const key = keyOf(block, ruleId);
  if (marks.has(key)) {
    marks = new Set([...marks].filter((m) => m !== key));
    emit();
    save();
  }
  const inBlock = blockMarks(block);
  return inBlock.some((m) => m.startsWith(`${ruleId}:`))
    ? { [REVIEWED_ATTR]: inBlock.filter((m) => !m.startsWith(`${ruleId}:`)) }
    : null;
};

/** Changes whenever a mark is added or removed (to recompute the problems). */
export const useReviewedVersion = () => {
  const [, tick] = useState(0);
  useEffect(() => {
    const fn = () => tick((n) => n + 1);
    listeners.add(fn);
    return () => listeners.delete(fn);
  }, []);
  return version;
};

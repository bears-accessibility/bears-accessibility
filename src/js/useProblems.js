/**
 * All current problems of the post (rules + AI results), sorted by severity.
 * Used by the sidebar and by the pre-publish check, so both see the same list.
 */
import { useEffect, useMemo, useState } from "@wordpress/element";
import { useSelect } from "@wordpress/data";
import SearchForProblems from "./SearchForProblems";
import { STORE as AUDIT_STORE } from "./audit/store";
import { sortBySeverity } from "./core/settings";
import { onGifChecked } from "./core/gifCheck";
import { onRecheck } from "./core/recheck";
import { useReviewedVersion } from "./core/reviewed";
import { readBlocks, readSite } from "./core/editorContext";

export const useProblems = (iframeBody) => {
  const editorSettings = useSelect((select) => select("core/block-editor").getSettings(), []);
  const postType = useSelect((select) => select("core/editor").getCurrentPostType?.(), []);
  const allBlocks = useSelect((select) => readBlocks(select, postType), [postType]);
  const siteData = useSelect((select) => readSite(select, allBlocks), [allBlocks]);
  const auditState = useSelect((select) => select(AUDIT_STORE).getState(), []);
  const postTitle = useSelect((select) => select("core/editor").getEditedPostAttribute("title") || "", []);

  // Some checks finish later (e.g. reading a GIF to see how long it moves).
  const [checkTick, setCheckTick] = useState(0);
  // "Not a problem" marks live outside the blocks: recompute when they change.
  const reviewedVersion = useReviewedVersion();
  useEffect(() => onGifChecked(() => setCheckTick((t) => t + 1)), []);
  useEffect(() => onRecheck(() => setCheckTick((t) => t + 1)), []);
  // The canvas is re-rendered a moment after the blocks change: check once more
  // then, so the checks that measure it do not lag one edit behind.
  useEffect(() => {
    const timer = setTimeout(() => setCheckTick((t) => t + 1), 500);
    return () => clearTimeout(timer);
  }, [allBlocks]);

  const problems = useMemo(
    () =>
      iframeBody
        ? sortBySeverity(SearchForProblems(allBlocks, iframeBody, editorSettings, { auditState, postTitle, postType, site: JSON.parse(siteData) }))
        : [],
    [allBlocks, siteData, postType, auditState, postTitle, checkTick, iframeBody, reviewedVersion],
  );

  return { problems, allBlocks, auditState, postTitle, editorSettings, postType };
};

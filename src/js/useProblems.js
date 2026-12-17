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

const flatten = (blocks) => (blocks || []).flatMap((b) => [b, ...flatten(b.innerBlocks)]);

export const useProblems = (iframeBody) => {
  const editorSettings = useSelect((select) => select("core/block-editor").getSettings(), []);
  const allBlocks = useSelect((select) => flatten(select("core/block-editor").getBlocks()));
  const auditState = useSelect((select) => select(AUDIT_STORE).getState(), []);
  const postTitle = useSelect((select) => select("core/editor").getEditedPostAttribute("title") || "", []);

  // Some checks finish later (e.g. reading a GIF to see how long it moves).
  const [checkTick, setCheckTick] = useState(0);
  // "Not a problem" marks live outside the blocks: recompute when they change.
  const reviewedVersion = useReviewedVersion();
  useEffect(() => onGifChecked(() => setCheckTick((t) => t + 1)), []);
  useEffect(() => onRecheck(() => setCheckTick((t) => t + 1)), []);

  const problems = useMemo(
    () =>
      iframeBody
        ? sortBySeverity(SearchForProblems(allBlocks, iframeBody, editorSettings, { auditState, postTitle }))
        : [],
    [allBlocks, auditState, postTitle, checkTick, iframeBody, reviewedVersion],
  );

  return { problems, allBlocks, auditState, postTitle, editorSettings };
};

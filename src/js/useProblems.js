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

/** While the user types, the checks wait for a pause this long (ms). */
const TYPING_PAUSE = 500;

/**
 * The blocks and title that the checks look at. While the user is typing in
 * the editor they follow only after a short pause, so that typing stays fast
 * on long pages. Every other change (and moving the mouse after typing) is
 * checked at once.
 */
const useCheckedContent = (blocks, title) => {
  const isTyping = useSelect((select) => !!select("core/block-editor").isTyping?.(), []);
  const latest = useMemo(() => ({ blocks, title }), [blocks, title]);
  const [checked, setChecked] = useState(latest);
  useEffect(() => {
    if (!isTyping) {
      setChecked(latest);
      return undefined;
    }
    const timer = setTimeout(() => setChecked(latest), TYPING_PAUSE);
    return () => clearTimeout(timer);
  }, [latest, isTyping]);
  return isTyping ? checked : latest;
};

export const useProblems = (iframeBody) => {
  const editorSettings = useSelect((select) => select("core/block-editor").getSettings(), []);
  const postType = useSelect((select) => select("core/editor").getCurrentPostType?.(), []);
  const allBlocks = useSelect((select) => readBlocks(select, postType), [postType]);
  const auditState = useSelect((select) => select(AUDIT_STORE).getState(), []);
  const postTitle = useSelect((select) => select("core/editor").getEditedPostAttribute("title") || "", []);
  const checked = useCheckedContent(allBlocks, postTitle);
  const siteData = useSelect((select) => readSite(select, checked.blocks), [checked.blocks]);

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
  }, [checked.blocks]);

  const problems = useMemo(
    () =>
      iframeBody
        ? sortBySeverity(SearchForProblems(checked.blocks, iframeBody, editorSettings, { auditState, postTitle: checked.title, postType, site: JSON.parse(siteData) }))
        : [],
    [checked.blocks, siteData, postType, auditState, checked.title, checkTick, iframeBody, reviewedVersion],
  );

  return { problems, allBlocks: checked.blocks, auditState, postTitle: checked.title, editorSettings, postType };
};

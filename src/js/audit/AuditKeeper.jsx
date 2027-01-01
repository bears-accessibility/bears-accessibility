/**
 * Always mounted, sidebar open or not: keeps the results of the AI check and
 * the "not a problem" marks for the next editor load, and runs the AI check on
 * save when that is turned on (Settings → BEARS).
 */
import { useEffect, useRef } from "@wordpress/element";
import { select, useSelect } from "@wordpress/data";
import { STORE } from "./store";
import { buildSnapshot, saveSnapshot } from "./persist";
import { collectAll, runAudits } from "./runner";
import { buildDocumentContext } from "../core/context";
import { readBlocks } from "../core/editorContext";
import { IMAGE_BLOCKS } from "../core/registerExtensions";
import { imageKey } from "../rules/image/imageContext";
import { isAiAvailable, settings } from "../core/settings";

const currentDoc = () => {
  const postType = select("core/editor").getCurrentPostType?.();
  return buildDocumentContext(readBlocks(select, postType), {
    postTitle: select("core/editor").getEditedPostAttribute?.("title") || "",
  });
};

const AuditKeeper = () => {
  const auditState = useSelect((s) => s(STORE).getState(), []);
  const entity = useSelect((s) => s("core/editor").getCurrentPostId?.(), []);
  const { isSaving, isAutosaving } = useSelect(
    (s) => ({
      isSaving: s("core/editor").isSavingPost?.(),
      isAutosaving: s("core/editor").isAutosavingPost?.(),
    }),
    [],
  );

  const wasSaving = useRef(false);
  useEffect(() => {
    if (settings.ai.autoCheckOnSave && isAiAvailable() && isSaving && !isAutosaving && !wasSaving.current) {
      runAudits(currentDoc());
    }
    wasSaving.current = isSaving;
  }, [isSaving, isAutosaving]);

  // Save once this session changed something (a check, a suggestion, a mark).
  const initialDismissed = useRef(null);
  useEffect(() => {
    // Stored results still loading: the marks that arrive are not a change.
    if (!auditState.ready || auditState.entity !== String(entity || "")) {
      initialDismissed.current = null;
      return;
    }
    if (initialDismissed.current === null) initialDismissed.current = auditState.dismissed;
    const touched =
      Object.values(auditState.runs || {}).some((r) => r.status === "done" || r.status === "error") ||
      Object.keys(auditState.results?.images || {}).length > 0 ||
      auditState.dismissed !== initialDismissed.current;
    if (!touched) return;
    const doc = currentDoc();
    const imageKeys = doc.allBlocks.filter((b) => IMAGE_BLOCKS.includes(b.name)).map((b) => imageKey(b, doc));
    saveSnapshot(auditState.entity, buildSnapshot(auditState, collectAll(doc), imageKeys));
  }, [auditState]);

  return null;
};

export default AuditKeeper;

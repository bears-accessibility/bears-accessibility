/**
 * Since 1.3 BEARS never blocks saving. Instead:
 *  - before publishing, the WordPress pre-publish panel lists how many
 *    certain errors are still in the post ("Show the issues" opens BEARS);
 *  - after updating an already published post, a notice says the same.
 * Only certain errors count here; warnings and suggestions never interrupt.
 */
import { __, _n, sprintf } from "@wordpress/i18n";
import { Button } from "@wordpress/components";
import { PluginPrePublishPanel } from "@wordpress/editor";
import { useEffect, useRef } from "@wordpress/element";
import { dispatch, select, useDispatch, useSelect } from "@wordpress/data";
import { useProblems } from "./useProblems";
import SearchForProblems from "./SearchForProblems";
import { STORE as AUDIT_STORE } from "./audit/store";
import { SEVERITY } from "./core/settings";
import { readBlocks, readSite } from "./core/editorContext";

const SIDEBAR = "bears-accessibility/bears-accessibility";

const openBears = () => {
  dispatch("core/editor").closePublishSidebar?.();
  const editPost = dispatch("core/edit-post");
  if (editPost?.openGeneralSidebar) editPost.openGeneralSidebar(SIDEBAR);
  else dispatch("core/interface").enableComplementaryArea("core", SIDEBAR);
  // Keyboard and screen reader users: land on the first card's title.
  setTimeout(() => window.dispatchEvent(new window.CustomEvent("bears:focus-first")), 300);
};

/** { total, errors } of everything still to do. */
const countsNow = (iframeBody) => {
  if (!iframeBody) return { total: 0, errors: 0 };
  const postType = select("core/editor").getCurrentPostType?.();
  const blocks = readBlocks(select, postType);
  const problems = SearchForProblems(
    blocks,
    iframeBody,
    select("core/block-editor").getSettings(),
    {
      auditState: select(AUDIT_STORE).getState(),
      postTitle: select("core/editor").getEditedPostAttribute("title") || "",
      postType,
      site: JSON.parse(readSite(select, blocks)),
    },
  );
  return { total: problems.length, errors: problems.filter((p) => p.severity === SEVERITY.ERROR).length };
};

/**
 * Names ALL remaining issues, not only the errors, so it never sounds as if
 * fixing the errors were enough. (Shown only when errors remain.)
 */
const message = (total, errors) =>
  total > errors
    ? sprintf(
        /* translators: 1: number of remaining issues (2 or more), 2: errors among them */
        _n(
          "%1$d accessibility issue is still in this post, %2$d of them errors. Some visitors may not be able to use the page.",
          "%1$d accessibility issues are still in this post, %2$d of them errors. Some visitors may not be able to use the page.",
          total,
          "bears-accessibility",
        ),
        total,
        errors,
      )
    : errorMessage(errors);

const errorMessage = (errors) =>
  sprintf(
    /* translators: %d: number of accessibility errors */
    _n(
      "%d accessibility error is still in this post. Some visitors may not be able to use the page.",
      "%d accessibility errors are still in this post. Some visitors may not be able to use the page.",
      errors,
      "bears-accessibility",
    ),
    errors,
  );

const PrePublishContent = ({ iframeBody }) => {
  const { problems } = useProblems(iframeBody);
  const errors = problems.filter((p) => p.severity === SEVERITY.ERROR).length;
  if (!errors) return null;
  const total = problems.length;
  return (
    <PluginPrePublishPanel
      title={__("Accessibility (BEARS)", "bears-accessibility")}
      icon="universal-access-alt" // same icon as the BEARS toolbar button
      initialOpen
    >
      <p>{message(total, errors)}</p>
      <Button variant="secondary" onClick={openBears}>
        {__("Show the issues", "bears-accessibility")}
      </Button>
      <p className="bears-muted">{__("You can still publish with the Publish button.", "bears-accessibility")}</p>
    </PluginPrePublishPanel>
  );
};

/** The code editor has no rendered page to check: say so, not nothing. */
const CodeEditorNote = () => (
  <PluginPrePublishPanel title={__("Accessibility (BEARS)", "bears-accessibility")} icon="universal-access-alt" initialOpen>
    <p>{__("BEARS checks the content in the visual editor. Switch back to the visual editor to see the issues.", "bears-accessibility")}</p>
  </PluginPrePublishPanel>
);

const PublishCheck = ({ iframeBody, codeEditor }) => {
  const { isPublishPanel, isSaving, isAutosaving, status } = useSelect((s) => ({
    isPublishPanel: s("core/editor").isPublishSidebarOpened?.(),
    isSaving: s("core/editor").isSavingPost(),
    isAutosaving: s("core/editor").isAutosavingPost(),
    status: s("core/editor").getCurrentPostAttribute("status"),
  }));
  const { createWarningNotice } = useDispatch("core/notices");
  const wasSaving = useRef(false);

  // Updating a published post: say what is left, once, after the save.
  useEffect(() => {
    if (wasSaving.current && !isSaving && !isAutosaving && status === "publish") {
      const { total, errors } = countsNow(iframeBody);
      if (errors) {
        createWarningNotice(message(total, errors), {
          id: "bears-errors-after-update",
          type: "snackbar",
          actions: [{ label: __("Show the issues", "bears-accessibility"), onClick: openBears }],
        });
      }
    }
    wasSaving.current = isSaving && !isAutosaving;
  }, [isSaving, isAutosaving]);

  if (!isPublishPanel) return null;
  return codeEditor ? <CodeEditorNote /> : <PrePublishContent iframeBody={iframeBody} />;
};

export default PublishCheck;

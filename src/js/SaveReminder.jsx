/**
 * At the end of the work (all clear / only postponed issues left): if the
 * post has unsaved changes, say so and offer the Save / Update button.
 * BEARS never saves by itself – on a published post that would put the
 * changes live without the editor deciding it.
 */
import { __ } from "@wordpress/i18n";
import { Button } from "@wordpress/components";
import { useDispatch, useSelect } from "@wordpress/data";

const SaveReminder = () => {
  const { dirty, saving } = useSelect((select) => {
    const editor = select("core/editor");
    return { dirty: editor.isEditedPostDirty(), saving: editor.isSavingPost() };
  }, []);
  const { savePost } = useDispatch("core/editor");
  if (!dirty && !saving) return null;
  return (
    <div className="bears-save-reminder">
      <p>{__("This page has unsaved changes.", "bears-accessibility")}</p>
      <Button
        variant="secondary"
        onClick={saving ? undefined : () => savePost()}
        isBusy={saving}
        aria-disabled={saving || undefined}
        __next40pxDefaultSize
      >
        {/* Same word as the editor's own button (WordPress says "Save" for published posts too). */}
        {__("Save", "bears-accessibility")}
      </Button>
    </div>
  );
};

export default SaveReminder;

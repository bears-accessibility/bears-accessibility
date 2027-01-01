/** The fix of an issue inside a synced pattern: open the pattern itself. */
import { __ } from "@wordpress/i18n";
import { select } from "@wordpress/data";
import ApplyButton from "./ApplyButton";

const SyncedFix = ({ patternId }) => (
  <div>
    <p>
      {__(
        "This is part of a synced pattern. Fix it in the pattern, and it is fixed everywhere the pattern is used.",
        "bears-accessibility",
      )}
    </p>
    <ApplyButton
      label={__("Edit the pattern", "bears-accessibility")}
      onClick={() => {
        const navigate = select("core/block-editor").getSettings().onNavigateToEntityRecord;
        if (navigate) navigate({ postId: patternId, postType: "wp_block" });
        else window.open(`post.php?post=${patternId}&action=edit`, "_blank");
        return false;
      }}
    />
  </div>
);

export default SyncedFix;

/**
 * Primary action of every fix form.
 *
 * Never rendered disabled: a disabled button does not say what is missing
 * (and is skipped by keyboard users). Instead, when the form is not ready,
 * clicking it shows `hint`. After a successful fix a short snackbar confirms it.
 */
import { useState } from "@wordpress/element";
import { Button } from "@wordpress/components";
import { useDispatch } from "@wordpress/data";
import { __ } from "@wordpress/i18n";
import { check } from "@wordpress/icons";
import { requestRecheck } from "./core/recheck";

const ApplyButton = ({ onClick, disabled = false, hint, label }) => {
  const [showHint, setShowHint] = useState(false);
  const { createSuccessNotice } = useDispatch("core/notices");

  return (
    <>
      {showHint && disabled && (
        <p className="bears-apply-hint" role="alert">
          {hint || __("Complete the fix above first.", "bears-accessibility")}
        </p>
      )}
      <Button
        variant="primary"
        className="btn-apply"
        icon={check}
        __next40pxDefaultSize
        onClick={() => {
          if (disabled) {
            setShowHint(true);
            return;
          }
          setShowHint(false);
          const result = onClick?.();
          // Checks that read the rendered canvas see the fix only after it re-renders.
          requestRecheck();
          if (result !== false) {
            createSuccessNotice(__("Fixed.", "bears-accessibility"), {
              type: "snackbar",
              id: "bears-fixed",
              // The sidebar announces "Fixed. N issues left." itself.
              speak: false,
            });
          }
        }}
      >
        {label || __("Apply", "bears-accessibility")}
      </Button>
    </>
  );
};

export default ApplyButton;

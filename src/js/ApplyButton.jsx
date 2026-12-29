/**
 * Primary action of every fix form.
 *
 * Never rendered disabled: a disabled button does not say what is missing
 * (and is skipped by keyboard users). Instead, when the form is not ready, it
 * looks inactive (aria-disabled, still focusable) and clicking it shows `hint`. After a successful fix a short snackbar confirms it.
 */
import { useEffect, useRef, useState } from "@wordpress/element";
import { Button } from "@wordpress/components";
import { useDispatch } from "@wordpress/data";
import { __ } from "@wordpress/i18n";
import { check } from "@wordpress/icons";
import { requestRecheck } from "./core/recheck";
import { InBar } from "./ActionBar";
import { errorIcon } from "./ai/statusIcons";

const ApplyButton = ({ onClick, disabled = false, hint, label }) => {
  const [showHint, setShowHint] = useState(false);
  // The button leaves with its card: still here a moment later means the
  // problem is still there, so nothing is reported as fixed.
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  const { createSuccessNotice } = useDispatch("core/notices");

  // The primary action lives in the card's fixed action bar.
  return (
    <>
      {/* What is missing: in the status line above the buttons. */}
      {showHint && disabled && (
        <InBar name="status">
          <p className="bears-apply-hint bears-ai-line is-error" role="alert">
            <span className="bears-ai-line__icon" aria-hidden="true">{errorIcon}</span>
            <span>{hint || __("Complete the fix above first.", "bears-accessibility")}</span>
          </p>
        </InBar>
      )}
      <InBar name="main">
      <Button
        variant="primary"
        className={disabled ? "btn-apply is-not-ready" : "btn-apply"}
        aria-disabled={disabled || undefined}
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
            setTimeout(() => {
              if (mounted.current) return;
              createSuccessNotice(__("Fixed.", "bears-accessibility"), {
                type: "snackbar",
                id: "bears-fixed",
                // The sidebar announces "Fixed. N issues left." itself.
                speak: false,
              });
            }, 1000);
          }
        }}
      >
        {label || __("Apply", "bears-accessibility")}
      </Button>
      </InBar>
    </>
  );
};

export default ApplyButton;

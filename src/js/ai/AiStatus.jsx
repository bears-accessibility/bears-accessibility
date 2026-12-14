import { __, sprintf } from "@wordpress/i18n";
import { Button, Notice, Spinner } from "@wordpress/components";
import { useEffect, useRef } from "@wordpress/element";
import { speak } from "@wordpress/a11y";

/**
 * Shared loading / error / retry UI for AI calls.
 */
const AiStatus = ({ status, error, retry, fatal, onRetry }) => {
  // Screen readers: say when the AI starts, and when its suggestion is ready.
  const prev = useRef(status);
  useEffect(() => {
    if (status === "loading" && prev.current !== "loading") {
      speak(__("Generating suggestion…", "bears-accessibility"), "polite");
    } else if (prev.current === "loading" && status === "done") {
      speak(__("The AI suggestion is ready.", "bears-accessibility"), "polite");
    } else if (prev.current === "loading" && status === "error" && error) {
      speak(error, "assertive");
    }
    prev.current = status;
  }, [status]);

  if (status === "loading") {
    return (
      <p className="bears-ai-status">
        <Spinner />{" "}
        {retry > 0
          ? sprintf(
              /* translators: %d: retry attempt number */
              __("The AI service is busy, retrying (%d)…", "bears-accessibility"),
              retry,
            )
          : __("Generating suggestion…", "bears-accessibility")}
      </p>
    );
  }
  if (status === "error") {
    return (
      <Notice spokenMessage="" status="error" isDismissible={false}>
        <p>{error}</p>
        {onRetry && !fatal && (
          <Button variant="link" onClick={onRetry}>
            {__("Try again", "bears-accessibility")}
          </Button>
        )}
      </Notice>
    );
  }
  return null;
};

export default AiStatus;

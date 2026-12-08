import { __, sprintf } from "@wordpress/i18n";
import { Button, Notice, Spinner } from "@wordpress/components";

/**
 * Shared loading / error / retry UI for AI calls.
 */
const AiStatus = ({ status, error, retry, fatal, onRetry }) => {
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
      <Notice status="error" isDismissible={false}>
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

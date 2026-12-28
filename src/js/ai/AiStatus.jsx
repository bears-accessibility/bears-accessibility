import { __, sprintf } from "@wordpress/i18n";
import { Button, Spinner } from "@wordpress/components";
import { InBar } from "../ActionBar";
import { errorIcon } from "./statusIcons";
import { useEffect, useRef } from "@wordpress/element";
import { speak } from "@wordpress/a11y";

/**
 * Shared loading / error / retry UI for AI calls.
 */
const AiStatus = ({ status, error, retry, fatal, onRetry, loadingText, empty = false }) => {
  const anchor = useRef(null);
  // Screen readers: say when the AI starts, and when its suggestion is ready
  // and where. Sighted users: the card scrolls to the result and its Apply
  // button (focus stays where it is; no animation with reduced motion).
  const prev = useRef(status);
  useEffect(() => {
    if (status === "loading" && prev.current !== "loading") {
      speak(loadingText || __("Generating suggestion…", "bears-accessibility"), "polite");
    } else if (prev.current === "loading" && status === "done" && !empty) {
      speak(__("The AI suggestion is ready. Compare it below and apply it.", "bears-accessibility"), "polite");
      setTimeout(() => {
        const card = anchor.current?.closest(".bears-issue__content");
        const target = card ? [...card.querySelectorAll(".btn-apply")].pop() || card.querySelector(".bears-before-after") : null;
        const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
        target?.scrollIntoView({ block: "nearest", behavior: reduced ? "auto" : "smooth" });
      }, 80);
    } else if (prev.current === "loading" && status === "error" && error) {
      speak(error, "assertive");
    }
    prev.current = status;
  }, [status]);

  if (status === "loading") {
    return (
      <InBar name="status">
      <p className="bears-ai-status bears-ai-line is-busy" ref={anchor}>
        <span className="bears-ai-line__icon" aria-hidden="true">
          <Spinner />
        </span>
        <span>
        {retry > 0
          ? sprintf(
              /* translators: %d: retry attempt number */
              __("The AI service is busy, retrying (%d)…", "bears-accessibility"),
              retry,
            )
          : loadingText || __("Generating suggestion…", "bears-accessibility")}
        </span>
      </p>
      </InBar>
    );
  }
  if (status === "error") {
    return (
      <InBar name="status">
        <p className="bears-ai-line is-error" ref={anchor}>
          <span className="bears-ai-line__icon" aria-hidden="true">{errorIcon}</span>
          <span>
            {error}{" "}
            {onRetry && !fatal && (
              <Button variant="link" onClick={onRetry}>
                {__("Try again", "bears-accessibility")}
              </Button>
            )}
          </span>
        </p>
      </InBar>
    );
  }
  // An empty anchor keeps the place, so the card can be found when the result arrives.
  return <span ref={anchor} hidden />;
};

export default AiStatus;

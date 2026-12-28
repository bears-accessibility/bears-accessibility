/**
 * AI action button in the same visual language as the core
 * "Generate Alt Text" button (full-width, outlined, icon + label).
 */
import { Button } from "@wordpress/components";
import { rotateRight } from "@wordpress/icons";
import { useContext, useEffect, useRef } from "@wordpress/element";
import { CardContext, InBar } from "../ActionBar";
import { __ } from "@wordpress/i18n";
import { infoIcon } from "./statusIcons";
import { SVG, Path } from "@wordpress/primitives";

export const aiIcon = (
  <SVG xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24">
    <Path d="M10 3.5l1.6 4.4 4.4 1.6-4.4 1.6L10 15.5l-1.6-4.4L4 9.5l4.4-1.6L10 3.5zm7.5 9l.9 2.1 2.1.9-2.1.9-.9 2.1-.9-2.1-2.1-.9 2.1-.9.9-2.1z" />
  </SVG>
);

/**
 * The card's AI button. In the fixed action bar it shows a short "AI" label;
 * its accessible name is the full action ("Suggest headers with AI"), and the
 * status line above it says what it does, what it is doing and what to do next
 * (aria-describedby). Busy: the card's text fields show a placeholder shimmer
 * and are read-only until the suggestion is in.
 *
 * done: a suggestion is already there, so a click asks for a NEW one.
 * inline: keep it inside the card (a second, special AI action).
 */
const AiButton = ({ onClick, busy = false, disabled = false, done = false, again, children, inline = false, ready, describe }) => {
  const { setAiState } = useContext(CardContext);
  const wasBusy = useRef(false);
  useEffect(() => {
    if (inline) return;
    if (busy) setAiState("busy");
    else if (wasBusy.current) setAiState(done ? "filled" : "idle");
    wasBusy.current = busy;
  }, [busy, done]);
  useEffect(() => () => !inline && setAiState("idle"), []);

  const action = done ? again || __("New suggestion with AI", "bears-accessibility") : children;
  const button = (
    <Button
      className={inline ? "bears-ai-button" : "bears-ai-button bears-ai-button--bar"}
      variant="secondary"
      // After a suggestion the button asks for a new one: ↻ instead of ✦.
      icon={done && !inline ? rotateRight : aiIcon}
      label={done && !inline ? action : undefined}
      showTooltip={done && !inline}
      // While busy the button stays enabled and focusable (a click is simply
      // ignored). Marking it disabled would make screen readers announce
      // "unavailable"; progress is announced by AiStatus instead.
      onClick={busy ? undefined : onClick}
      disabled={disabled}
      isBusy={busy}
      aria-label={inline ? undefined : action}
      aria-describedby={inline ? undefined : "bears-actionbar-status"}
      __next40pxDefaultSize
    >
      {inline ? action : __("AI", "bears-accessibility")}
    </Button>
  );
  if (inline) return button;
  return (
    <>
      {/* What the button does (idle) or what to do next (after a suggestion).
          While busy, AiStatus says what it is doing. */}
      {!busy && (
        <InBar name="status">
          <p className={done ? "bears-ai-line is-ready" : "bears-ai-line"}>
            <span className="bears-ai-line__icon" aria-hidden="true">
              {done ? infoIcon : aiIcon}
            </span>
            <span>{done ? ready || __("Review or edit the suggestion before applying it.", "bears-accessibility") : describe || children}</span>
          </p>
        </InBar>
      )}
      <InBar name="ai">{button}</InBar>
    </>
  );
};

export default AiButton;

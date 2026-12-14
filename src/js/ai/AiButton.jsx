/**
 * AI action button in the same visual language as the core
 * "Generate Alt Text" button (full-width, outlined, icon + label).
 */
import { Button } from "@wordpress/components";
import { SVG, Path } from "@wordpress/primitives";

export const aiIcon = (
  <SVG xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24">
    <Path d="M10 3.5l1.6 4.4 4.4 1.6-4.4 1.6L10 15.5l-1.6-4.4L4 9.5l4.4-1.6L10 3.5zm7.5 9l.9 2.1 2.1.9-2.1.9-.9 2.1-.9-2.1-2.1-.9 2.1-.9.9-2.1z" />
  </SVG>
);

const AiButton = ({ onClick, busy = false, disabled = false, children }) => (
  <Button
    className="bears-ai-button"
    variant="secondary"
    icon={aiIcon}
    // While busy the button stays enabled and focusable (a click is simply
    // ignored). Marking it disabled would make screen readers announce
    // "unavailable"; progress is announced by AiStatus instead.
    onClick={busy ? undefined : onClick}
    disabled={disabled}
    isBusy={busy}
    __next40pxDefaultSize
  >
    {children}
  </Button>
);

export default AiButton;

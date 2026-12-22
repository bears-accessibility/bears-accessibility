/**
 * Another way to fix the issue (a second path): a quiet full-width row under
 * the blue primary button. Plain text until hovered or focused, so it never
 * competes with the primary action.
 */
import { Button } from "@wordpress/components";
import { __ } from "@wordpress/i18n";

const OptionButton = ({ onClick, children, href, target, ...rest }) => (
  // One group per row, so the card's own spacing applies once around it.
  // "Other ways:" shows once, before the first row (CSS hides the rest).
  <div className="bears-option-group">
    <p className="bears-option-label">{__("Other ways:", "bears-accessibility")}</p>
    <Button variant="tertiary" className="bears-option" onClick={onClick} href={href} target={target} {...rest}>
      {children}
    </Button>
  </div>
);

export default OptionButton;

/**
 * Another way to fix the issue (a second path): an outlined full-width button.
 * The filled blue stays with the primary action.
 */
import { Button } from "@wordpress/components";
import { __ } from "@wordpress/i18n";
import { pencil } from "@wordpress/icons";

const OptionButton = ({ onClick, children, href, target, ...rest }) => (
  // One group per row, so the card's own spacing applies once around it.
  // "Other ways:" shows once, before the first row (CSS hides the rest).
  <div className="bears-option-group">
    <p className="bears-option-label">{__("Other ways", "bears-accessibility")}</p>
    <Button variant="secondary" icon={pencil} __next40pxDefaultSize className="bears-option" onClick={onClick} href={href} target={target} {...rest}>
      {children}
    </Button>
  </div>
);

export default OptionButton;

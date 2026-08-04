import { Button } from "@wordpress/components";
import { __ } from "@wordpress/i18n";
import { check } from "@wordpress/icons";

const ApplyButton = ({ onClick, disabled }) => {
  return (
    <Button
      variant="secondary"
      onClick={onClick}
      disabled={disabled}
      className="btn-apply"
      icon={check}
    >
      {__("Apply", "bears-accessibility")}
    </Button>
  );
};

export default ApplyButton;

/**
 * Severity shown by shape as well as colour (WCAG 1.4.1): a filled circle for
 * errors, a triangle for warnings, an "i" for suggestions.
 */
import { SVG, Path, Circle } from "@wordpress/primitives";

const SeverityIcon = ({ severity, size = 12 }) => {
  const common = { width: size, height: size, viewBox: "0 0 16 16", "aria-hidden": true, focusable: "false", className: "bears-sev-icon" };
  if (severity === "done") {
    return (
      <SVG {...common}>
        <Circle cx="8" cy="8" r="6.6" fill="none" stroke="currentColor" strokeWidth="1.5" />
        <Path d="M5 8.2l2 2 4-4.2" fill="none" stroke="currentColor" strokeWidth="1.6" />
      </SVG>
    );
  }
  if (severity === "dismissed") {
    return (
      <SVG {...common}>
        <Circle cx="8" cy="8" r="6.6" fill="none" stroke="currentColor" strokeWidth="1.5" />
        <Path d="M4.8 8h6.4" fill="none" stroke="currentColor" strokeWidth="1.6" />
      </SVG>
    );
  }
  if (severity === "error") {
    return (
      <SVG {...common}>
        <Circle cx="8" cy="8" r="6" fill="currentColor" />
      </SVG>
    );
  }
  if (severity === "warning") {
    return (
      <SVG {...common}>
        <Path d="M8 1.5 15 14.5H1z" fill="currentColor" />
      </SVG>
    );
  }
  return (
    <SVG {...common}>
      <Circle cx="8" cy="8" r="6.5" fill="currentColor" />
      <Path d="M7.2 7h1.6v4.5H7.2zM7.2 4.3h1.6v1.6H7.2z" fill="#fff" />
    </SVG>
  );
};

export default SeverityIcon;

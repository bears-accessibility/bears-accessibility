/**
 * "After the fix:" preview, the same on every card where BEARS writes or
 * assembles text. The original is visible in the editor, so only the result
 * is shown. Pass the result as children, or several of them as rows.
 */
import { __ } from "@wordpress/i18n";

const AfterFix = ({ rows, children, className = "" }) => (
  <div className={`bears-link-preview ${className}`.trim()}>
    <span className="bears-link-preview__label">{__("After the fix:", "bears-accessibility")}</span>
    {rows ? rows.map((row, i) => <div key={i}>{row}</div>) : children}
  </div>
);

export default AfterFix;

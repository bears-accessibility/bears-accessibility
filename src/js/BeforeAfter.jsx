/**
 * "Before / After the fix" preview, the same on every card that changes text.
 * Rows: [{ before: node, after: node }].
 */
import Clamp from "./Clamp";
import { __ } from "@wordpress/i18n";

const BeforeAfter = ({ rows }) => (
  <div className="bears-preview bears-before-after">
    <div>
      <span className="bears-preview__label">{__("Before", "bears-accessibility")}</span>
      {rows.map((r, i) => (
        <Clamp key={i}>{r.before}</Clamp>
      ))}
    </div>
    <div>
      <span className="bears-preview__label">{__("After the fix", "bears-accessibility")}</span>
      {rows.map((r, i) => (
        <div key={i}>{r.after}</div>
      ))}
    </div>
  </div>
);

export default BeforeAfter;

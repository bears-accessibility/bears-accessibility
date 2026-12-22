/**
 * Before → after preview for heading fixes (level change, new text,
 * heading ↔ paragraph). Shows the editor exactly which heading is meant
 * and what it becomes, plus the previous heading for level fixes.
 */
import { __ } from "@wordpress/i18n";
import { toPlainText } from "./core/text";

const clip = (text, max = 60) => {
  const plain = toPlainText(text || "").trim();
  return plain.length > max ? `${plain.slice(0, max).replace(/\s\S*$/, "")}…` : plain;
};

/** level: 1–6 for a heading, 0 for a paragraph. */
const Line = ({ level, text }) => (
  <span className="bears-heading-preview__line">
    <span className={`bears-level-chip${level ? "" : " is-paragraph"}`} aria-hidden="true">
      {level ? `H${level}` : "¶"}
    </span>
    <span className="screen-reader-text">
      {level ? `H${level}: ` : `${__("Paragraph", "bears-accessibility")}: `}
    </span>
    {clip(text) || "—"}
  </span>
);

const HeadingPreview = ({ from, to, previous }) => (
  <div className="bears-link-preview bears-heading-preview">
    <span className="bears-link-preview__label">{__("After the fix:", "bears-accessibility")}</span>
    {/* The previous heading first: it is the reason for the new level. */}
    {previous && (
      <div className="bears-heading-preview__context">
        {__("Previous heading:", "bears-accessibility")} <Line {...previous} />
      </div>
    )}
    <div className="bears-heading-preview__change">
      <Line {...from} />
      <span className="bears-heading-preview__arrow" aria-label={__("becomes", "bears-accessibility")}>
        ↓
      </span>
      {to ? <Line {...to} /> : <span className="bears-heading-preview__removed">{__("(removed)", "bears-accessibility")}</span>}
    </div>
  </div>
);

export default HeadingPreview;

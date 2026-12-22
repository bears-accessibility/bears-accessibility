/**
 * "More" disclosure inside a fix form: the card stays short, nothing is lost.
 * Same look as "Why it matters".
 */
const More = ({ summary, children, open = false }) => (
  <details className="bears-issue__more bears-more" open={open || undefined}>
    <summary>{summary}</summary>
    {children}
  </details>
);

export default More;

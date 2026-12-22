/**
 * Long quoted text (the paragraph a card is about, a "before" text): at most
 * `lines` lines, with a button to show all of it. The text is also marked in
 * the editor, so the short form loses nothing.
 */
import { useLayoutEffect, useRef, useState } from "@wordpress/element";
import { __ } from "@wordpress/i18n";

const Clamp = ({ children, lines = 3, as: Tag = "div", className = "" }) => {
  const ref = useRef(null);
  const [open, setOpen] = useState(false);
  const [long, setLong] = useState(false);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || open) return;
    setLong(el.scrollHeight > el.clientHeight + 2);
  });

  return (
    <>
      <Tag
        ref={ref}
        className={`${className} bears-clamp${open ? "" : " is-clamped"}`.trim()}
        style={open ? undefined : { WebkitLineClamp: lines }}
      >
        {children}
      </Tag>
      {(long || open) && (
        <button type="button" className="button-link bears-clamp__toggle" aria-expanded={open} onClick={() => setOpen(!open)}>
          {open ? __("Show less", "bears-accessibility") : __("Show all of it", "bears-accessibility")}
        </button>
      )}
    </>
  );
};

export default Clamp;

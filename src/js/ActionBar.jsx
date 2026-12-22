/**
 * The fixed action bar at the bottom of the card (1.4.1 card system).
 *
 * The card has two parts: the scrolling content and this bar, which always
 * stays visible and never covers a field (the content ends above it). The
 * primary button (ApplyButton) and the card's AI button (AiButton) render
 * into the bar through portals, so every rule keeps its own form code and
 * still gets the same layout:
 *
 *   "not a problem": condition sentence + gray button
 *   ──────────
 *   status line   – what the AI button does / is doing / did
 *   [✦ AI] [✓ Primary action]
 *
 * The status line belongs to the AI button; without AI there is neither.
 */
import { createContext, createPortal, useContext, useEffect, useRef, useState } from "@wordpress/element";

/** The bar's DOM element (null outside the sidebar: then render inline). */
export const ActionBarContext = createContext(null);

/** Card-level state the bar's buttons report to the card (AI busy/filled). */
export const CardContext = createContext({ setAiState: () => {} });

const slot = (bar, name) => bar?.querySelector(`.bears-actionbar__${name}`) || null;

/** Render children into a slot of the bar, or in place when there is no bar. */
export const InBar = ({ name, children }) => {
  const bar = useContext(ActionBarContext);
  const target = slot(bar, name);
  return target ? createPortal(children, target) : children;
};

/**
 * "More below": a thin row at the top of the bar, only while the card goes on
 * below it. Inside the bar, so it never covers a button.
 */
const MoreBelow = ({ barRef }) => {
  const [more, setMore] = useState(false);
  useEffect(() => {
    const scroller = barRef.current?.closest(".bears-sidebar__scroll");
    const card = barRef.current?.parentElement;
    if (!scroller || !card) return undefined;
    const update = () => {
      const bar = barRef.current;
      if (!bar) return;
      // More below when the bar sticks (it is not yet at the card's end).
      const cardBottom = card.getBoundingClientRect().bottom;
      const barBottom = bar.getBoundingClientRect().bottom;
      setMore(cardBottom - barBottom > 8);
    };
    update();
    scroller.addEventListener("scroll", update, { passive: true });
    const ro = window.ResizeObserver ? new window.ResizeObserver(update) : null;
    ro?.observe(scroller);
    ro?.observe(card);
    return () => {
      scroller.removeEventListener("scroll", update);
      ro?.disconnect();
    };
  }, []);
  // No "More below" row: the bar is always in view, so a soft shadow on its
  // top edge says that the card goes on under it.
  useEffect(() => {
    barRef.current?.classList.toggle("has-more", more);
  }, [more]);
  return null;
};

/** The bar itself: the card's last part (sticky), see the comment above. */
export const ActionBar = ({ barRef }) => {
  const own = useRef(null);
  return (
    <div
      className="bears-actionbar"
      ref={(el) => {
        own.current = el;
        barRef(el);
      }}
    >
      <MoreBelow barRef={own} />
      {/* Not a live region: AiStatus announces progress and results itself. */}
      <div className="bears-actionbar__status" id="bears-actionbar-status" />
      <div className="bears-actionbar__buttons">
        <div className="bears-actionbar__ai" />
        <div className="bears-actionbar__main" />
      </div>
    </div>
  );
};

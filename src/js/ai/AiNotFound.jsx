/**
 * The AI had no answer: say so above the buttons and put the cursor in the
 * field the editor has to fill. The line goes away with the first keystroke.
 */
import { useEffect, useRef, useState } from "@wordpress/element";
import { InBar } from "../ActionBar";
import { errorIcon } from "./statusIcons";

const Line = ({ children }) => {
  const line = useRef(null);
  const [typed, setTyped] = useState(false);
  useEffect(() => {
    let card;
    const onInput = () => setTyped(true);
    // After the busy state: the field is writable again.
    const timer = setTimeout(() => {
      card = line.current?.closest(".bears-issue__content");
      card?.querySelector('input[type="text"], textarea')?.focus();
      card?.addEventListener("input", onInput);
    }, 100);
    return () => {
      clearTimeout(timer);
      card?.removeEventListener("input", onInput);
    };
  }, []);
  if (typed) return null;
  return (
    <p className="bears-ai-line is-error" role="alert" ref={line}>
      <span className="bears-ai-line__icon" aria-hidden="true">{errorIcon}</span>
      {children}
    </p>
  );
};

const AiNotFound = ({ children }) => (
  <InBar name="status">
    <Line>{children}</Line>
  </InBar>
);

export default AiNotFound;

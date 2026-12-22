import { __, sprintf } from "@wordpress/i18n";
import { speak } from "@wordpress/a11y";
import { useEffect, useRef } from "@wordpress/element";

export const ALT_MAX = 125;

/**
 * Length of a text alternative as a full sentence: empty, fine, or too long.
 * Screen readers hear it only when the text crosses the limit, not on every key.
 */
export const AltLengthHint = ({ text, max = ALT_MAX }) => {
  const length = (text || "").length;
  const over = length > max;
  const wasOver = useRef(over);

  useEffect(() => {
    if (over === wasOver.current) return;
    wasOver.current = over;
    speak(
      over
        ? sprintf(
            /* translators: 1: number of characters over the limit, 2: recommended maximum */
            __("The description is %1$d characters longer than the recommended %2$d.", "bears-accessibility"),
            length - max,
            max,
          )
        : __("The description length is fine now.", "bears-accessibility"),
      "polite",
    );
  }, [over, length, max]);

  let message;
  if (!length) {
    message = sprintf(
      /* translators: %d: recommended maximum number of characters */
      __("No description yet. Up to %d characters is recommended.", "bears-accessibility"),
      max,
    );
  } else if (over) {
    message = sprintf(
      /* translators: 1: current length, 2: characters over the limit, 3: recommended maximum */
      __("The description is %1$d characters, %2$d more than the recommended %3$d. Shorten it.", "bears-accessibility"),
      length,
      length - max,
      max,
    );
  } else {
    message = sprintf(
      /* translators: 1: current length, 2: recommended maximum */
      __("The description is %1$d characters. That is fine; up to %2$d is recommended.", "bears-accessibility"),
      length,
      max,
    );
  }
  return <span className={over ? "bears-error" : ""}>{message}</span>;
};

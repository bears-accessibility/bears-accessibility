/**
 * The status line's icons: filled, 16px, the same slot and weight as the AI icon.
 */
import { SVG, Path } from "@wordpress/primitives";

const filled = (d) => (
  <SVG xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24">
    <Path fillRule="evenodd" d={d} />
  </SVG>
);

export const infoIcon = filled(
  "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM10.7 10.8h2.6v6h-2.6zM12 6.4a1.6 1.6 0 1 0 0 3.2 1.6 1.6 0 0 0 0-3.2z",
);
export const errorIcon = filled(
  "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM10.7 6.8h2.6v7h-2.6zM12 14.8a1.6 1.6 0 1 0 0 3.2 1.6 1.6 0 0 0 0-3.2z",
);

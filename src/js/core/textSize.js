/**
 * WCAG "large text": at least 18pt (24px), or at least 14pt (18.66px) bold.
 */
export const LARGE_PX = 24;
export const LARGE_BOLD_PX = 14 * (4 / 3) - 0.01; // browsers report 18.66px
export const BOLD_WEIGHT = 700;

export const isLargeText = (fontSize, fontWeight) =>
  fontSize >= LARGE_PX || (fontWeight >= BOLD_WEIGHT && fontSize >= LARGE_BOLD_PX);

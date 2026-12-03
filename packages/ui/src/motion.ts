/** Whether the user has asked for less motion, in which case nothing flies, slides or scrolls smoothly. */
export function prefersLessMotion(): boolean {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/**
 * Everything a person can choose looks the same in every component: raised, so
 * it can be pressed, and marked as if with a highlighter when it is chosen.
 * Dark green is for what does something (Button) or shows where you are (menu).
 */
export const choiceStyles = {
  on: "border-ink bg-accent text-ink shadow-raised",
  off: "border-line-strong bg-white text-ink shadow-raised hover:border-ink hover:bg-accent/30",
  /** Goes down while it is pressed */
  press: "transition-all enabled:active:translate-y-px enabled:active:shadow-well",
};

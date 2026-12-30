import type { MouseEvent } from "react";

/** Runs `go` for a plain click and leaves clicks with a modifier key to the browser, so "open in a new tab" keeps working. */
export const plainClick = (go: () => void) => (e: MouseEvent): void => {
  if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
  e.preventDefault();
  go();
};

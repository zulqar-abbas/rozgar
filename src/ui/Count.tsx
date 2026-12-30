import { useEffect, useRef, useState } from "react";

const MS = 380;

/** The big number of jobs. It rolls to a new value; screen readers hear only the final one, from `App`. */
export const Count = ({ value }: { value: number }) => {
  const [shown, setShown] = useState(value);
  const now = useRef(value);
  useEffect(() => {
    const from = now.current;
    const set = (n: number): void => { now.current = n; setShown(n); };
    if (from === 0 || from === value || window.matchMedia("(prefers-reduced-motion: reduce)").matches) { set(value); return; }
    let frame = 0;
    let start: number | null = null;
    const step = (t: number): void => {
      start ??= t;
      const p = Math.min(1, (t - start) / MS);
      set(Math.round(from + (value - from) * (1 - (1 - p) ** 3)));
      if (p < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [value]);
  return <>{shown.toLocaleString("en-US")}</>;
};

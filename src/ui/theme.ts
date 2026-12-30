export type Theme = "light" | "dark";
const KEY = "theme";

/** The theme on screen: the visitor's own choice, or else what their device asks for. */
export const currentTheme = (): Theme => {
  const chosen = document.documentElement.dataset.theme;
  if (chosen === "light" || chosen === "dark") return chosen;
  return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
};
/** Applies and remembers a choice. Colours live in `styles/base.css` as `light-dark()` pairs. */
export const setTheme = (theme: Theme): void => {
  document.documentElement.dataset.theme = theme;
  try { localStorage.setItem(KEY, theme); } catch { /* Blocked storage: the choice lasts for this visit. */ }
};
/** Called before the first render, so a returning visitor does not see the wrong theme. */
export const restoreTheme = (): void => {
  try {
    const saved = localStorage.getItem(KEY);
    if (saved === "light" || saved === "dark") document.documentElement.dataset.theme = saved;
  } catch { /* Blocked storage: follow the device. */ }
};

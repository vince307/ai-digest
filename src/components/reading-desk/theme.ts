// Theme constants shared by the head script (layout) and the theme switcher. No imports from `src/core/`:
// a client component imports this module.
export const THEME_STORAGE_KEY = "ai-digest-theme";
export const THEMES = ["light", "dark"] as const;
export type Theme = (typeof THEMES)[number];
export const DEFAULT_THEME: Theme = "dark";

export function isTheme(value: unknown): value is Theme {
  return value === "light" || value === "dark";
}

// Runs synchronously in <head> before the first paint. The server renders `<html class="dark">` (the default);
// a stored theme other than the default swaps the class. Exactly `light` or `dark` is accepted; anything else,
// or no `localStorage`, keeps the default.
export const THEME_SCRIPT = `(function(){try{var t=localStorage.getItem(${JSON.stringify(THEME_STORAGE_KEY)});if((t==="light"||t==="dark")&&t!==${JSON.stringify(DEFAULT_THEME)}){var c=document.documentElement.classList;c.remove(${JSON.stringify(DEFAULT_THEME)});c.add(t)}}catch(e){}})()`;

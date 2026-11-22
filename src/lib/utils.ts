// Copied from the Reading Desk kit; the merge is extended with the theme's font sizes.
import { clsx, type ClassValue } from "clsx";
import { extendTailwindMerge } from "tailwind-merge";

/**
 * The font-size names of `@theme` in `src/app/globals.css` (`--text-<name>` with a `--line-height` companion).
 * Without them tailwind-merge reads `text-small` as a colour and drops it beside `text-foreground`, so an outline
 * button, a tag chip or a select silently fell back to the body size (signal-portal-settings visual gate).
 * `utils.test.ts` keeps this list equal to the stylesheet.
 */
export const THEME_FONT_SIZES = ["display", "h1", "h2", "body", "small", "mono"] as const;

const twMerge = extendTailwindMerge({ extend: { theme: { text: [...THEME_FONT_SIZES] } } });

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

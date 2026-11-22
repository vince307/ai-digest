"use client";
// The theme switcher of the app shell. Both labels are rendered and the `dark:` variant hides the wrong one
// (`display: none`, so it is outside the accessibility tree): the server and the client render the same markup and
// no React state depends on the theme. JavaScript runs on click (swap the class on <html>, store the choice) and in
// a layout effect on every mount that re-applies the stored theme: needed after the Strict Mode remount in development
// (Next guide „Preventing flash before hydration”, „Re-applying attributes in development”); in production it repeats
// what the head script did and keeps a navigation in step with a choice made in another tab.
import { useLayoutEffect } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { MoonIcon, SunIcon } from "./icons";
import { isTheme, THEME_STORAGE_KEY, type Theme } from "./theme";

/** Replaces the theme class on <html>: the old one is removed, never kept beside the new one. */
function applyTheme(theme: Theme): void {
  const classes = document.documentElement.classList;
  classes.remove(theme === "light" ? "dark" : "light");
  classes.add(theme);
}

/**
 * Re-applies the stored theme on mount. Also used by `global-error.tsx`: it replaces the root layout's <html> with its
 * own `className`, so without this a light-theme owner would see the error page dark.
 */
export function useStoredTheme(): void {
  useLayoutEffect(() => {
    try {
      const stored = localStorage.getItem(THEME_STORAGE_KEY);
      if (isTheme(stored)) applyTheme(stored);
    } catch {
      // No storage: the server's default theme stays.
    }
  }, []);
}

export function ThemeToggle({ className }: { className?: string }) {
  useStoredTheme();

  function toggle() {
    const next: Theme = document.documentElement.classList.contains("light") ? "dark" : "light";
    applyTheme(next);
    try {
      localStorage.setItem(THEME_STORAGE_KEY, next);
    } catch {
      // No storage: the switch still applies to this page.
    }
  }

  return (
    <Button
      type="button"
      variant="ghost"
      onClick={toggle}
      className={cn("h-11 justify-start gap-3 bg-transparent", className)}
    >
      <span className="hidden items-center gap-3 dark:inline-flex">
        <SunIcon className="size-4.5 shrink-0" />
        <span className="sr-only nav:not-sr-only nav:whitespace-nowrap">Motyw jasny</span>
      </span>
      <span className="inline-flex items-center gap-3 dark:hidden">
        <MoonIcon className="size-4.5 shrink-0" />
        <span className="sr-only nav:not-sr-only nav:whitespace-nowrap">Motyw ciemny</span>
      </span>
    </Button>
  );
}

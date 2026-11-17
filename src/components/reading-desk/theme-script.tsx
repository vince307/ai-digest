"use client";
// The stored-theme script for <head> (Next guide „Preventing flash before hydration”). A client component so the
// type differs between the server HTML (`text/javascript`, executed while parsing) and any client render
// (`text/plain`, a data block): React never warns about a <script> rendered on the client.
import { THEME_SCRIPT } from "./theme";

export function ThemeScript() {
  return (
    <script
      type={typeof window === "undefined" ? "text/javascript" : "text/plain"}
      suppressHydrationWarning
      dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }}
    />
  );
}

import type { Page } from "@playwright/test";

/** The page's one action toast (FR-018): where a successful action's sentence shows for 5 s. */
export const toast = (page: Page) => page.getByRole("status", { name: "Wynik akcji" });

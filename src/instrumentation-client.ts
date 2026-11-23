// Reports uncaught errors and unhandled rejections through the client error channel (`/api/client-error`).
// Runs before hydration on every App Router page, the static landing included. Errors caught by our own error
// boundaries are reported by `ErrorView`, not here (Next sends those to console.error only), so nothing is doubled.
// Imports only the client-safe `src/lib` word module, never `src/core`.
import { reportClientError } from "@/lib/client-error";

window.addEventListener("error", (event) => {
  // ResizeObserver notices and cross-origin "Script error." arrive with no error object: browser noise, skipped.
  if (event.error === null || event.error === undefined) return;
  void reportClientError({ kind: "window_error", error: event.error });
});

window.addEventListener("unhandledrejection", (event) => {
  void reportClientError({ kind: "unhandled_rejection", error: event.reason });
});

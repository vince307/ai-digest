"use client";

/**
 * The jump „Rozmowa” at the top of the item page (owner only: `ItemBody` renders it only with a chat).
 * DESIGN-GAP 1: the Signal kit has no jump to the chat; it is a plain in-page link in the style of „← Materiały”.
 * The default navigation is kept (works before hydration); with JS the pane heading also takes focus.
 */
export function ChatJump() {
  return (
    <a
      href="#chat"
      className="inline-flex min-h-11 items-center gap-1 self-start text-small underline underline-offset-4"
      onClick={(e) => {
        // A modifier click opens the link elsewhere: this page does not navigate, so its focus stays where it is.
        if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
        // After the default action: the hash navigation runs once this handler returns and would blur a heading
        // focused synchronously (its target is not focusable), so the focus waits a task.
        setTimeout(() => document.getElementById("chat-heading")?.focus({ preventScroll: true }), 0);
      }}
    >
      Rozmowa
      <span aria-hidden="true">↓</span>
    </a>
  );
}

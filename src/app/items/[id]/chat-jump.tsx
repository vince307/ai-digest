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
      onClick={() => {
        document.getElementById("chat-heading")?.focus({ preventScroll: true });
      }}
    >
      Rozmowa
      <span aria-hidden="true">↓</span>
    </a>
  );
}

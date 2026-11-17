// No server import and no "use client": the sidebar (server) and the login forms (client) both render it.
/** The brand mark: the accent tile with the digest glyph. */
export function BrandMark() {
  return (
    <span
      aria-hidden="true"
      className="flex size-8 shrink-0 items-center justify-center rounded-md bg-accent text-accent-foreground"
    >
      <svg
        viewBox="0 0 24 24"
        className="size-4.5"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
      >
        <path d="M7 5v14M11 8h8M11 12h6M11 16h4" />
      </svg>
    </span>
  );
}

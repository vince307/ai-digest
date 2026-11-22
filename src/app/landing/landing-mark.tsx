/** The brand tile: a CSS gradient square with the glyph inline, no image file. Sized by the parent's CSS. */
export function LandingMark() {
  return (
    <span className="mark" aria-hidden="true">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round">
        <path d="M7 5v14M11 8h8M11 12h6M11 16h4" />
      </svg>
    </span>
  );
}

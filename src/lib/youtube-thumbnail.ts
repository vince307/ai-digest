const VIDEO_ID = /^[A-Za-z0-9_-]{1,64}$/;

/** The only place that names the thumbnail host; `null` for anything that is not a video id (posts included). */
export function youtubeThumbnailUrl(id: string): string | null {
  if (!VIDEO_ID.test(id) || id.startsWith("post-")) return null;
  return `https://i.ytimg.com/vi/${id}/mqdefault.jpg`;
}

/** YouTube answers a missing or removed video with a grey 120x90 placeholder, not an error; the real image is larger. */
const PLACEHOLDER_MAX_WIDTH = 120;

/** True for an image that decoded but is the placeholder (or empty): the row then shows its icon instead. */
export function isPlaceholderThumbnail(naturalWidth: number): boolean {
  return naturalWidth <= PLACEHOLDER_MAX_WIDTH;
}

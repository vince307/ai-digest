const VIDEO_ID = /^[A-Za-z0-9_-]{1,64}$/;

/** The only place that names the thumbnail host; `null` for anything that is not a video id (posts included). */
export function youtubeThumbnailUrl(id: string): string | null {
  if (!VIDEO_ID.test(id) || id.startsWith("post-")) return null;
  return `https://i.ytimg.com/vi/${id}/mqdefault.jpg`;
}

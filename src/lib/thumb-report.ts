// The pure state of the row thumbnails: what a settled image is, and when a page's thumbnails count as failed together.
// Client-safe, no src/core import. No URL, id or count ever leaves through it: the report is one fixed word.
import { isPlaceholderThumbnail } from "./youtube-thumbnail";

export type ThumbState = "ok" | "error" | "placeholder";

/** The state of a settled image by its decoded width; zero (a broken image) is checked first, as the placeholder rule is true for 0 too. */
export function thumbStateOf(naturalWidth: number): ThumbState {
  if (naturalWidth === 0) return "error";
  return isPlaceholderThumbnail(naturalWidth) ? "placeholder" : "ok";
}

export const THUMB_FAILURES = 3;

/**
 * Counts each image once, on its first settle (a ref callback runs again on every render). After the 3rd failure,
 * while no image has loaded, `report` runs once.
 */
export function createThumbTracker(report: () => void) {
  const counted = new WeakSet<object>();
  let failed = 0;
  let loaded = 0;
  let sent = false;
  return {
    settle(node: object, state: ThumbState): void {
      if (counted.has(node)) return;
      counted.add(node);
      if (state === "ok") {
        loaded += 1;
        return;
      }
      failed += 1;
      if (failed >= THUMB_FAILURES && loaded === 0 && !sent) {
        sent = true;
        report();
      }
    },
  };
}

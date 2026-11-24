"use client";

// The thumbnail image of a video row (client leaf of `ItemThumb`). It hides itself when the load fails or when YouTube
// answered its grey placeholder for a missing video (decoded, so no error event), and the icon underneath shows. The
// node stays mounted with `hidden` and carries `data-thumb="ok|error|placeholder"` once settled (absent before), so a
// test or a reader can tell. When the first 3 thumbnails of a page all fail, one fixed-word report goes out.
import { useState } from "react";
import { reportClientError } from "@/lib/client-error";
import { createThumbTracker, thumbStateOf, type ThumbState } from "@/lib/thumb-report";

const tracker = createThumbTracker(() => {
  void reportClientError({ kind: "thumb", error: new Error("thumb"), reason: "all_failed" });
});

export function ThumbImage({ src }: { src: string }) {
  const [state, setState] = useState<ThumbState | null>(null);
  const settle = (img: HTMLImageElement, next: ThumbState) => {
    tracker.settle(img, next);
    setState((prev) => prev ?? next);
  };
  // A ref callback also covers an image that finished loading before hydration (no load event reaches React then).
  const check = (img: HTMLImageElement | null) => {
    if (img && img.complete) settle(img, thumbStateOf(img.naturalWidth));
  };
  return (
    // eslint-disable-next-line @next/next/no-img-element -- the browser loads the public thumbnail itself; next/image would fetch it through our server and need remotePatterns
    <img
      ref={check}
      src={src}
      alt=""
      loading="lazy"
      decoding="async"
      referrerPolicy="no-referrer"
      hidden={state === "error" || state === "placeholder"}
      data-thumb={state ?? undefined}
      onLoad={(e) => settle(e.currentTarget, thumbStateOf(e.currentTarget.naturalWidth))}
      onError={(e) => settle(e.currentTarget, "error")}
      className="absolute inset-0 size-full object-cover saturate-35 transition duration-(--motion-fast) group-hover:saturate-100"
    />
  );
}

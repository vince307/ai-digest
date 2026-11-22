"use client";

// The thumbnail image of a video row (client leaf of `ItemThumb`). It hides itself when the load fails or when YouTube
// answered its grey placeholder for a missing video (decoded, so no error event), and the icon underneath shows.
import { useState } from "react";
import { isPlaceholderThumbnail } from "@/lib/youtube-thumbnail";

export function ThumbImage({ src }: { src: string }) {
  const [hidden, setHidden] = useState(false);
  // A ref callback also covers an image that finished loading before hydration (no load event reaches React then).
  const check = (img: HTMLImageElement | null) => {
    if (img && img.complete && (img.naturalWidth === 0 || isPlaceholderThumbnail(img.naturalWidth))) setHidden(true);
  };
  if (hidden) return null;
  return (
    // eslint-disable-next-line @next/next/no-img-element -- the browser loads the public thumbnail itself; next/image would fetch it through our server and need remotePatterns
    <img
      ref={check}
      src={src}
      alt=""
      loading="lazy"
      decoding="async"
      referrerPolicy="no-referrer"
      onLoad={(e) => {
        if (isPlaceholderThumbnail(e.currentTarget.naturalWidth)) setHidden(true);
      }}
      onError={() => setHidden(true)}
      className="absolute inset-0 size-full object-cover saturate-35 transition duration-(--motion-fast) group-hover:saturate-100"
    />
  );
}

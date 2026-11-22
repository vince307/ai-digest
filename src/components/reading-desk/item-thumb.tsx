// The row thumbnail (Signal „Archiwum”): a 76x48 box with the kind icon; a video gets the YouTube image over it,
// desaturated until the row is hovered. The image is a plain <img> from the browser (no referrer, lazy); when it fails
// the icon underneath stays. A blog post has no image. Server component, no client code.
import { youtubeThumbnailUrl } from "@/lib/youtube-thumbnail";
import { FileTextIcon, VideoIcon } from "./icons";

export function ItemThumb({ id, kind }: { id: string; kind: "video" | "post" }) {
  const url = kind === "video" ? youtubeThumbnailUrl(id) : null;
  return (
    <span className="relative flex h-12 w-19 shrink-0 items-center justify-center overflow-hidden rounded-sm border bg-surface-raised text-accent max-narrow:h-10 max-narrow:w-11.5">
      {kind === "post" ? <FileTextIcon className="size-5" /> : <VideoIcon className="size-5" />}
      {url !== null && (
        // eslint-disable-next-line @next/next/no-img-element -- the browser loads the public thumbnail itself; next/image would fetch it through our server and need remotePatterns
        <img
          src={url}
          alt=""
          loading="lazy"
          decoding="async"
          referrerPolicy="no-referrer"
          className="absolute inset-0 size-full object-cover saturate-35 transition duration-(--motion-fast) group-hover:saturate-100"
        />
      )}
    </span>
  );
}

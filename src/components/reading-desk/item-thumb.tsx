// The row thumbnail (Signal „Archiwum”): a 76x48 box with the kind icon; a video gets the YouTube image over it,
// desaturated until the row is hovered. The image is `ThumbImage` (a plain <img> from the browser, no referrer, lazy);
// when it fails or is YouTube's placeholder it hides and the icon underneath stays. A blog post has no image. Server
// component; the only client code is that leaf.
import { youtubeThumbnailUrl } from "@/lib/youtube-thumbnail";
import { FileTextIcon, VideoIcon } from "./icons";
import { ThumbImage } from "./thumb-image";

export function ItemThumb({ id, kind }: { id: string; kind: "video" | "post" }) {
  const url = kind === "video" ? youtubeThumbnailUrl(id) : null;
  return (
    <span className="relative flex h-12 w-19 shrink-0 items-center justify-center overflow-hidden rounded-sm border bg-surface-raised text-accent max-narrow:h-10 max-narrow:w-11.5">
      {kind === "post" ? <FileTextIcon className="size-5" /> : <VideoIcon className="size-5" />}
      {url !== null && <ThumbImage src={url} />}
    </span>
  );
}

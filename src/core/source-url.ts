export type SourceTarget =
  | { kind: "youtube"; by: { handle: string } | { id: string } | { username: string } }
  | { kind: "blog"; url: string }
  | { kind: "rejected"; reason: string };

const YT_HOSTS = ["youtube.com", "youtu.be", "youtube-nocookie.com"];
const CHANNEL_ID = /^UC[A-Za-z0-9_-]{22}$/;
const NOT_CHANNEL = "not a channel URL; use the channel's @handle URL";

const rejected = (reason: string): SourceTarget => ({ kind: "rejected", reason });
const isYouTubeHost = (host: string) => YT_HOSTS.some((h) => host === h || host.endsWith(`.${h}`));

function decode(segment: string): string | null {
  try {
    return decodeURIComponent(segment);
  } catch {
    return null;
  }
}

/** Parses locally; never fetches a youtube.com page. */
export function classifySource(input: string): SourceTarget {
  const text = input.trim();
  if (/^@[^\s/]+$/.test(text)) return { kind: "youtube", by: { handle: text } };

  // A bare host such as `youtube.com/@x` has no scheme; give it one for parsing only.
  const candidate = /^(www\.|m\.)?youtube\.com(\/|$)/i.test(text) ? `https://${text}` : text;
  let url: URL;
  try {
    url = new URL(candidate);
  } catch {
    return rejected("not a URL or an @handle");
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") return rejected("only http(s) URLs are supported");

  const host = url.hostname.toLowerCase();
  if (!isYouTubeHost(host)) return { kind: "blog", url: text };

  if (host === "youtu.be" || host.endsWith(".youtu.be")) return rejected("a video or playlist URL, not a channel");
  if (!["youtube.com", "www.youtube.com", "m.youtube.com"].includes(host)) return rejected(NOT_CHANNEL);

  const [first, second] = url.pathname.split("/").filter(Boolean);
  if (first?.startsWith("@")) {
    const handle = decode(first);
    return handle && handle.length > 1 ? { kind: "youtube", by: { handle } } : rejected(NOT_CHANNEL);
  }
  if (first === "channel" && second && CHANNEL_ID.test(second)) return { kind: "youtube", by: { id: second } };
  if (first === "user" && second) return { kind: "youtube", by: { username: second } };
  if (first === "c") return rejected("use the channel's @handle URL");
  if (["watch", "shorts", "playlist", "live"].includes(first ?? "")) {
    return rejected("a video or playlist URL, not a channel");
  }
  return rejected(NOT_CHANNEL);
}

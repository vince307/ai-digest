export type ProbeClass = "ok" | "blocked" | "no_captions" | "unavailable" | "error";

export interface ProbeResult {
  result: ProbeClass;
  ms: number;
  chars?: number;
  bytes?: number;
  detail?: string;
}

export interface ProbeVideo {
  id: string;
  lang: "pl" | "en";
}

/** One line, no quotes or control characters, capped: safe inside `detail="..."`. */
export function sanitizeDetail(text: string): string {
  const flat = text
    .replace(/([a-z][a-z0-9+.-]*:\/\/)[^\s/@]+@/gi, "$1***@")
    .replace(/"/g, "'").replace(/[\u0000-\u001f\u007f]+/g, " ").replace(/\s+/g, " ").trim();
  return flat.length > 200 ? `${flat.slice(0, 199)}\u2026` : flat;
}

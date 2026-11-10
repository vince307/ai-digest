export interface CaptionTrack {
  languageCode: string;
  kind?: string;
  /** First caption of the default audio track (`audioTracks[defaultAudioTrackIndex]`): the original's own ASR track. */
  defaultAudio?: boolean;
}

/** `[mm:ss]` body of a timestamp; `h:mm:ss` from one hour. Fractions are floored. */
export function formatTimestamp(seconds: number): string {
  const total = Math.floor(seconds);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const pair = (n: number) => String(n).padStart(2, "0");
  return h > 0 ? `${h}:${pair(m)}:${pair(s)}` : `${pair(m)}:${pair(s)}`;
}

const baseOf = (code: string) => code.split("-")[0].toLowerCase();

/**
 * The track to read: the first one in the audio language's base (`en-US` -> `en`), else the default audio
 * track's caption, else the auto-generated track (its language is the spoken one), else the first listed.
 * An auto-dubbed video lists one `asr` track per dub, sorted by name, so the first `asr` track is not the
 * spoken language; the default audio track (the original) says which one is.
 */
export function pickTrack(tracks: CaptionTrack[], audioLanguage: string | null): CaptionTrack | undefined {
  if (tracks.length === 0) return undefined;
  const want = audioLanguage ? baseOf(audioLanguage) : undefined;
  return (
    (want ? tracks.find((t) => baseOf(t.languageCode) === want) : undefined) ??
    tracks.find((t) => t.defaultAudio) ??
    tracks.find((t) => t.kind === "asr") ??
    tracks[0]
  );
}

const CUE_TIMING = /^(?:(\d+):)?(\d{2}):(\d{2})\.(\d{3})\s+-->/;

export interface CaptionLine {
  start: number;
  text: string;
}

/**
 * Caption lines of a WebVTT file. A rolling auto-caption repeats each line in the next cues; a line equal to the
 * previous emitted one is dropped, so every line appears once, stamped with the cue where it first appeared.
 */
export function parseVtt(vtt: string): CaptionLine[] {
  const out: CaptionLine[] = [];
  let start: number | undefined;
  for (const raw of vtt.split("\n")) {
    const timing = CUE_TIMING.exec(raw);
    if (timing) {
      start = Number(timing[1] ?? 0) * 3600 + Number(timing[2]) * 60 + Number(timing[3]) + Number(timing[4]) / 1000;
      continue;
    }
    if (start === undefined || raw.includes("-->")) continue;
    const text = raw.replace(/<[^>]*>/g, "").trim();
    if (!text) continue;
    if (out.length > 0 && out[out.length - 1].text === text) continue;
    out.push({ start, text });
  }
  return out;
}

export function renderLines(lines: CaptionLine[]): string {
  return lines.map((l) => `[${formatTimestamp(l.start)}] ${l.text}`).join("\n");
}

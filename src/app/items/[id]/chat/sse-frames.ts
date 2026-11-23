// Shared by the chat and the share stream clients (client-safe, no imports).

export interface Frame {
  event: string;
  data: Record<string, unknown>;
}

/** The event names the routes send; any other name is a bad frame. */
export const KNOWN_EVENTS = new Set(["meta", "delta", "done", "stopped", "paused", "error"]);

/**
 * Splits the buffer into complete SSE frames; the rest stays in the buffer. `bad` counts the complete frames that were
 * dropped (malformed JSON or an unknown event name), so the caller can report a broken stream.
 */
export function takeFrames(buffer: string): { frames: Frame[]; rest: string; bad: number } {
  const parts = buffer.split("\n\n");
  const rest = parts.pop() ?? "";
  const frames: Frame[] = [];
  let bad = 0;
  for (const part of parts) {
    let event = "";
    let data = "";
    for (const line of part.split("\n")) {
      if (line.startsWith("event: ")) event = line.slice(7);
      else if (line.startsWith("data: ")) data += line.slice(6);
    }
    if (!event) continue;
    if (!KNOWN_EVENTS.has(event)) {
      bad += 1;
      continue;
    }
    try {
      frames.push({ event, data: JSON.parse(data || "{}") as Record<string, unknown> });
    } catch {
      bad += 1;
    }
  }
  return { frames, rest, bad };
}

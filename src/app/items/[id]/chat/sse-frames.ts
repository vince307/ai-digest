// Shared by the chat and the share stream clients (client-safe, no imports).

export interface Frame {
  event: string;
  data: Record<string, unknown>;
}

/** Splits the buffer into complete SSE frames; the rest stays in the buffer. */
export function takeFrames(buffer: string): { frames: Frame[]; rest: string } {
  const parts = buffer.split("\n\n");
  const rest = parts.pop() ?? "";
  const frames: Frame[] = [];
  for (const part of parts) {
    let event = "";
    let data = "";
    for (const line of part.split("\n")) {
      if (line.startsWith("event: ")) event = line.slice(7);
      else if (line.startsWith("data: ")) data += line.slice(6);
    }
    if (!event) continue;
    try {
      frames.push({ event, data: JSON.parse(data || "{}") as Record<string, unknown> });
    } catch {
      // a malformed frame is skipped
    }
  }
  return { frames, rest };
}

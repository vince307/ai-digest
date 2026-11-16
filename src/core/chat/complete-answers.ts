import type { Message, Turn } from "../db/chat";

// Kept apart from `share-input.ts`: the item page imports this, and `share-input.ts` pulls in `context.ts` and the
// summary prompt readers, which read files through `import.meta.url` and cannot be bundled into a page.
/** The newest `complete` answer of each question; a stopped, paused, interrupted or failed answer never counts. */
export function completeAnswers(turns: Turn[]): string[] {
  const out: string[] = [];
  for (const t of turns) {
    const answer = [...t.versions].reverse().find((v: Message) => v.status === "complete");
    if (answer) out.push(answer.content);
  }
  return out;
}

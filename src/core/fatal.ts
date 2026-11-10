import { scrubUserinfo } from "./transcripts/types";

/** Top-level failure line: the message only (never a stack), with URL userinfo hidden, not capped. */
export function fatalLine(err: unknown): string {
  return scrubUserinfo(err instanceof Error ? err.message : String(err));
}

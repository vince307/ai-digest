// Test-only: lifts the chat-wide subscription pause an earlier spec (item-chat's limit case) left in the E2E root's
// chat.db, so a spec that needs a generation starts from an open chat. Never touches anything but the pause row.
import { existsSync } from "node:fs";
import { join } from "node:path";
import Database from "better-sqlite3";

export function clearChatPause(): void {
  const dir = process.env.AI_DIGEST_E2E_DIR;
  if (!dir) throw new Error("chat-state: AI_DIGEST_E2E_DIR is not set");
  const file = join(dir, "root", "data", "chat.db");
  if (!existsSync(file)) return;
  const db = new Database(file, { fileMustExist: true });
  try {
    db.pragma("busy_timeout = 5000");
    db.prepare("DELETE FROM chat_pause").run();
  } finally {
    db.close();
  }
}

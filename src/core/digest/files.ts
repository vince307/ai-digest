import { readdirSync } from "node:fs";
import { join } from "node:path";

/** Names in `<root>/digest/`; a missing directory is no files. The one reader for `orphanedEditions`. */
export function digestFiles(root: string): string[] {
  try {
    return readdirSync(join(root, "digest"));
  } catch {
    return [];
  }
}

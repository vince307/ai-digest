import { join } from "node:path";
import { resolveRoot } from "./paths";
import { defaultRunAddSourceDeps, runAddSource } from "./run-add-source";
import { defaultRunFetchDeps, runFetch } from "./run-fetch";

async function main(): Promise<number> {
  const command = process.argv[2];
  if (command !== "fetch" && command !== "add-source") {
    console.error(`Unknown command: ${command ?? "(none)"}. Usage: fetch | add-source <url>`);
    return 2;
  }
  // AI_DIGEST_ROOT is read from the real process environment only: inside .env it has no effect.
  const root = resolveRoot(process.env);
  try {
    process.loadEnvFile(join(root, ".env"));
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code !== "ENOENT") throw err;
  }
  if (command === "add-source") return runAddSource(defaultRunAddSourceDeps(root), process.argv[3]);
  return runFetch(defaultRunFetchDeps(root));
}

main().then(
  (code) => {
    process.exitCode = code;
  },
  (err) => {
    // Message only: never the object or a stack trace.
    console.error(err instanceof Error ? err.message : String(err));
    process.exitCode = 2;
  },
);

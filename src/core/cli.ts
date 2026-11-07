import { join } from "node:path";
import { resolveRoot } from "./paths";
import { defaultRunFetchDeps, runFetch } from "./run-fetch";

async function main(): Promise<number> {
  if (process.argv[2] !== "fetch") {
    console.error(`Unknown command: ${process.argv[2] ?? "(none)"}. Usage: fetch`);
    return 2;
  }
  // AI_DIGEST_ROOT is read from the real process environment only: inside .env it has no effect.
  const root = resolveRoot(process.env);
  try {
    process.loadEnvFile(join(root, ".env"));
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code !== "ENOENT") throw err;
  }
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

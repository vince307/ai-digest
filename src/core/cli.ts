import { defaultRunFetchDeps, runFetch } from "./run-fetch";

async function main(): Promise<number> {
  try {
    process.loadEnvFile();
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code !== "ENOENT") throw err;
  }
  if (process.argv[2] !== "fetch") {
    console.error(`Unknown command: ${process.argv[2] ?? "(none)"}. Usage: fetch`);
    return 2;
  }
  return runFetch(defaultRunFetchDeps());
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

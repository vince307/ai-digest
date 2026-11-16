import { existsSync, realpathSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";

const SDK = join("node_modules", "@anthropic-ai", "claude-agent-sdk", "package.json");

function isMusl(): boolean {
  if (process.platform !== "linux") return false;
  try {
    const header = (process.report?.getReport() as { header?: { glibcVersionRuntime?: string } } | undefined)?.header;
    return !header?.glibcVersionRuntime;
  } catch {
    return false;
  }
}

/** Platform package names to try, the likelier flavour first (linux has a glibc and a musl build). */
function candidates(platform: string, arch: string): string[] {
  const base = `@anthropic-ai/claude-agent-sdk-${platform}-${arch}`;
  if (platform !== "linux") return [base];
  return isMusl() ? [`${base}-musl`, base] : [base, `${base}-musl`];
}

/**
 * The bundled Claude CLI binary of the SDK's platform package, or null. pnpm does not hoist the platform package, so
 * it is resolved from the SDK's real path (its sibling in the store), looking in the working directory and its parent
 * (image: `/app/portal` -> `/app`). Never reads the environment.
 */
export function resolveClaudeExecutable(deps: { cwd?: string; platform?: string; arch?: string } = {}): string | null {
  const cwd = deps.cwd ?? process.cwd();
  const names = candidates(deps.platform ?? process.platform, deps.arch ?? process.arch);
  const file = (deps.platform ?? process.platform) === "win32" ? "claude.exe" : "claude";
  for (const dir of [cwd, dirname(cwd)]) {
    const sdk = join(dir, SDK);
    if (!existsSync(sdk)) continue;
    let require: NodeJS.Require;
    try {
      require = createRequire(realpathSync(sdk));
    } catch {
      continue;
    }
    for (const name of names) {
      try {
        const bin = join(dirname(require.resolve(`${name}/package.json`)), file);
        if (existsSync(bin)) return bin;
      } catch {
        // this flavour is not installed
      }
    }
  }
  return null;
}

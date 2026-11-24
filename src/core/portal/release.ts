// The release identity of the running image: the commit the image was built from (build arg AI_DIGEST_BUILD_SHA,
// see the Dockerfile). Server-side only; the raw client value never reaches a log line.
type Env = Record<string, string | undefined>;

const SHA = /^[0-9a-f]{40}$/;

/** The server's own build sha: `AI_DIGEST_BUILD_SHA` when it is 40 lowercase hex, else null. */
export function serverBuild(env: Env): string | null {
  const value = env.AI_DIGEST_BUILD_SHA;
  return typeof value === "string" && SHA.test(value) ? value : null;
}

/** Line word `tag=`: the first 12 hex of the server build, or `none`. */
export function tagWord(env: Env): string {
  const sha = serverBuild(env);
  return sha === null ? "none" : sha.slice(0, 12);
}

/**
 * Line word `build=` for the build id a client reported: absent or `none` -> `none`; not 40 lowercase hex -> `other`;
 * equal to the server's sha -> `same`; else the first 12 hex (the stale release a skewed page came from).
 */
export function buildWord(client: string | undefined, env: Env): string {
  if (client === undefined || client === "none") return "none";
  if (!SHA.test(client)) return "other";
  return client === serverBuild(env) ? "same" : client.slice(0, 12);
}

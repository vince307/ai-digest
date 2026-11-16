/** How long past `TURN_MAX_MS` a turn may keep the single-flight slot before it is cut off. */
export const DEADLINE_GRACE_MS = 10_000;

/**
 * Races `p` against a hard deadline: when it expires first, the result is `onExpire()` even if `p` never settles (an SDK
 * generator that ignores its abort). The timer is always cleared; a rejection of `p` passes through.
 */
export function withDeadline<T>(p: Promise<T>, ms: number, onExpire: () => T): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const expired = new Promise<T>((resolve) => {
    timer = setTimeout(() => resolve(onExpire()), ms);
  });
  return Promise.race([p, expired]).finally(() => clearTimeout(timer));
}

/**
 * Rule R for environment-class failures: a failure is recorded without spending an attempt and held here.
 * It is counted when a later item in the same batch passes, dropped when the batch is stopped, and at the
 * natural end counted only if some item passed. Pending entries are always the trailing failure streak, so
 * no state outlives the run.
 */
export interface PendingFailures<T> {
  add(entry: T): void;
  /** An item passed: returns the pending entries (to be counted) and clears them. */
  pass(): T[];
  /** The batch stopped: returns how many entries were dropped uncounted and clears them. */
  drop(): number;
  /** Natural end of the batch: the entries to count when something passed, otherwise none (dropped). */
  end(hadPass: boolean): { toCount: T[]; dropped: number };
}

export function createPendingFailures<T>(): PendingFailures<T> {
  let entries: T[] = [];
  const take = () => {
    const taken = entries;
    entries = [];
    return taken;
  };
  return {
    add: (entry) => void entries.push(entry),
    pass: take,
    drop: () => take().length,
    end: (hadPass) => {
      const taken = take();
      return hadPass ? { toCount: taken, dropped: 0 } : { toCount: [], dropped: taken.length };
    },
  };
}

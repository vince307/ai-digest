import type { Db } from "./db/open";

/**
 * Test helper: wraps a real database so that chosen prepared statements throw on demand.
 * `fail` is called with the SQL text and the 1-based call number of that statement; returning an Error makes
 * `run`/`get`/`all` of that call throw it. Everything else is the real database.
 */
export function faultyDb(db: Db, fail: (sql: string, call: number) => Error | undefined): Db {
  return new Proxy(db, {
    get(target, prop) {
      const value = Reflect.get(target, prop, target) as unknown;
      if (prop !== "prepare" || typeof value !== "function") return typeof value === "function" ? value.bind(target) : value;
      return (sql: string) => {
        const stmt = target.prepare(sql);
        let call = 0;
        return new Proxy(stmt, {
          get(s, m) {
            const member = Reflect.get(s, m, s) as unknown;
            if (typeof member !== "function") return member;
            if (m !== "run" && m !== "get" && m !== "all") return member.bind(s);
            return (...args: unknown[]) => {
              call += 1;
              const e = fail(sql, call);
              if (e) throw e;
              return (member as (...a: unknown[]) => unknown).apply(s, args);
            };
          },
        });
      };
    },
  });
}

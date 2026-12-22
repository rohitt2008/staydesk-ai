import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
export function connect(file = ":memory:") {
  const sqlite = new DatabaseSync(file);
  sqlite.exec("PRAGMA busy_timeout=4000;PRAGMA journal_mode=WAL");
  if (
    !sqlite
      .prepare(
        "SELECT 1 FROM sqlite_master WHERE type='table' AND name='calls'",
      )
      .get()
  )
    sqlite.exec(
      readFileSync(
        new URL("../drizzle/0000_swift_captain_stacy.sql", import.meta.url),
        "utf8",
      ),
    );
  return {
    sqlite,
    prepare: (q: string) => ({
      bind: (...params: (string | number | null)[]) => ({
        all: async () => ({ results: sqlite.prepare(q).all(...params) }),
        run: async () => sqlite.prepare(q).run(...params),
      }),
    }),
  };
}

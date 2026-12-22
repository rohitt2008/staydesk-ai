import { DatabaseSync } from "node:sqlite";
import { mkdirSync, readFileSync } from "node:fs";
import { dirname } from "node:path";

function initialize(sqlite: DatabaseSync) {
  sqlite.exec(
    "PRAGMA busy_timeout=4000; PRAGMA journal_mode=WAL; BEGIN IMMEDIATE",
  );
  try {
    if (
      !sqlite
        .prepare(
          "SELECT 1 FROM sqlite_master WHERE type='table' AND name='calls'",
        )
        .get()
    ) {
      sqlite.exec(
        readFileSync(
          new URL("../drizzle/0000_swift_captain_stacy.sql", import.meta.url),
          "utf8",
        ),
      );
    }
    for (const table of [
      "rooms",
      "calls",
      "turns",
      "reservations",
      "requests",
    ]) {
      sqlite.prepare("SELECT 1 FROM " + table + " LIMIT 0").all();
    }
    sqlite.exec("COMMIT");
  } catch (error) {
    sqlite.exec("ROLLBACK");
    throw error;
  }
}

export function connect(file = ":memory:") {
  if (file !== ":memory:") mkdirSync(dirname(file), { recursive: true });
  const sqlite = new DatabaseSync(file);
  try {
    initialize(sqlite);
  } catch (error) {
    sqlite.close();
    throw error;
  }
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

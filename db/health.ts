import type { DatabaseSync } from "node:sqlite";

export function health(sqlite: DatabaseSync) {
  try {
    sqlite.prepare("SELECT id FROM rooms LIMIT 1").get();
    return { status: 200, body: { ok: true, service: "staydesk" } };
  } catch {
    return { status: 503, body: { ok: false, service: "staydesk" } };
  }
}

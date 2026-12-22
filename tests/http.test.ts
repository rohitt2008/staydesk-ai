import { test } from "node:test";
import assert from "node:assert/strict";
import { endpoint } from "../agent/api";
import { connect } from "../db/sqlite";

test("Malformed, mislabeled, oversized and cross-site JSON are rejected before writes", async (t) => {
  const db = connect();
  t.after(() => db.sqlite.close());
  for (const [body, contentType, origin, status] of [
    ["{", "application/json", "same-origin", 400],
    ["{}", "application/jsonp", "same-origin", 403],
    ["अ".repeat(1400), "application/json", "same-origin", 413],
    ["{}", "application/json", "cross-site", 403],
  ] as const) {
    const request = new Request("http://localhost/api/desk", {
      method: "POST",
      headers: { "content-type": contentType, "sec-fetch-site": origin },
      body,
    });
    assert.equal((await endpoint(request, db, {})).status, status);
  }
  assert.equal(db.sqlite.prepare("SELECT count(*) n FROM calls").get()?.n, 0);
});

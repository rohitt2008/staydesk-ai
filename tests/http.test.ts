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

import { health } from "../db/health";
test("Readiness reflects the database without creating guest activity", () => {
  const db = connect();
  assert.deepEqual(health(db.sqlite), {
    status: 200,
    body: { ok: true, service: "staydesk" },
  });
  assert.equal(db.sqlite.prepare("SELECT COUNT(*) n FROM calls").get()?.n, 0);
  db.sqlite.close();
  assert.equal(health(db.sqlite).status, 503);
});

import { byteRange } from "../server/range";
test("MP4 seeking handles suffix, open, clamped and invalid ranges", () => {
  assert.deepEqual(byteRange("bytes=-10", 100), { start: 90, end: 99 });
  assert.deepEqual(byteRange("bytes=50-", 100), { start: 50, end: 99 });
  assert.deepEqual(byteRange("bytes=12-140", 100), { start: 12, end: 99 });
  assert.equal(byteRange("bytes=100-", 100), null);
  assert.equal(byteRange("bytes=9-2", 100), null);
  assert.equal(byteRange("bytes=-0", 100), null);
  assert.equal(byteRange(undefined, 100), undefined);
});

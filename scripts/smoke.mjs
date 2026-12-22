import assert from "node:assert/strict";
const origin = new URL(process.argv[2] || "http://127.0.0.1:8080").origin;
async function get(path, options = {}, expected = 200) {
  const response = await fetch(origin + path, {
    signal: AbortSignal.timeout(90000),
    ...options,
  });
  assert.equal(
    response.status,
    expected,
    path + " returned HTTP " + response.status,
  );
  return response;
}
assert.match(await (await get("/")).text(), /<title>StayDesk AI/);
assert.deepEqual(await (await get("/healthz")).json(), {
  ok: true,
  service: "staydesk",
});
const clip = await get(
  "/staydesk-tour.mp4",
  { headers: { Range: "bytes=0-31" } },
  206,
);
assert.match(clip.headers.get("content-range") || "", /^bytes 0-31\//);
assert.equal((await clip.arrayBuffer()).byteLength, 32);
const owner = crypto.randomUUID();
async function desk(op, extra = {}) {
  const res = await get("/api/desk", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ hotel: "AZR", owner, op, ...extra }),
  });
  assert.match(res.headers.get("cache-control") || "", /no-store/);
  const data = await res.json();
  assert.equal(data.error, undefined);
  return data;
}
const { call } = await desk("start");
assert.ok(call);
try {
  const turn = (message) =>
    desk("turn", { call, key: crypto.randomUUID(), message });
  assert.match((await turn("What time is check-in?")).text, /2 PM/);
  assert.match(
    (await turn("Deluxe this weekend for two adults")).text,
    /9,000/,
  );
  assert.match((await turn("Actually we are three guests")).text, /15,998/);
  const dashboard = await desk("dashboard");
  assert.equal(dashboard.reservations.length, 0);
  assert.equal(dashboard.calls[0].id, call);
} finally {
  await desk("end", { call });
}
console.log(
  origin +
    " passed readiness, MP4 range, policy, room quotes and dashboard checks.",
);

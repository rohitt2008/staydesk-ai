import test from "node:test";
import assert from "node:assert/strict";
import { api } from "../app/client";

test("A proxy waiting page or lost response never becomes an agent reply or an automatic write retry", async (t) => {
  const original = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  Object.defineProperty(globalThis, "localStorage", {
    configurable: true,
    value: { getItem: () => crypto.randomUUID() },
  });
  t.after(() => {
    if (original) Object.defineProperty(globalThis, "localStorage", original);
    else Reflect.deleteProperty(globalThis, "localStorage");
  });
  const request = t.mock.method(
    globalThis,
    "fetch",
    async () => new Response("<html>Booting</html>"),
  );
  await assert.rejects(api("AZR", "start"), /still connecting/);
  request.mock.mockImplementation(async () => {
    throw new TypeError("network");
  });
  await assert.rejects(
    api("AZR", "turn", { message: "confirm" }),
    /check the dashboard/,
  );
  assert.equal(request.mock.callCount(), 2);
  request.mock.mockImplementation(async () =>
    Response.json({ error: "Session ended" }),
  );
  await assert.rejects(api("AZR", "turn"), /Session ended/);
});

import { connect } from "../db/sqlite";
import { handle } from "../agent/api";
import { performance } from "node:perf_hooks";

const db = connect();
const ms: number[] = [];
let completed = 0;
for (let i = 0; i < 40; i++) {
  const base = { owner: crypto.randomUUID(), hotel: "AZR" };
  const { call } = await handle(db, { ...base, op: "start" });
  let ok = true;
  for (const [message, expect] of [
    ["When is check-in?", "2 PM"],
    ["Deluxe this weekend for two adults", "9,000"],
    ["Actually we are three guests", "15,998"],
    ["Family Suite", "15,998"],
    ["Riya Shah", "four digits"],
    ["4826", "confirm"],
    ["Confirm", "AZR-"],
    ["Extra towels to room 204", "204"],
  ]) {
    const t = performance.now();
    const reply = await handle(db, {
      ...base,
      call,
      op: "turn",
      message,
      key: crypto.randomUUID(),
    });
    ms.push(performance.now() - t);
    if (!reply.text?.includes(expect)) ok = false;
  }
  const result = await handle(db, { ...base, op: "dashboard" });
  if (
    ok &&
    result.reservations.length === 1 &&
    result.reservations[0].price === 15998 &&
    result.requests.length === 1
  )
    completed++;
}
ms.sort((a, b) => a - b);
const percentile = (p: number) =>
  Number(ms[Math.ceil(ms.length * p) - 1].toFixed(3));
console.log({
  completed,
  scenarios: 40,
  turns: ms.length,
  medianMs: percentile(0.5),
  p95Ms: percentile(0.95),
});
db.sqlite.close();
if (completed !== 40) process.exitCode = 1;

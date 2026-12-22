export function visitor() {
  let owner = localStorage.getItem("staydesk-visitor");
  if (!owner) {
    owner = crypto.randomUUID();
    localStorage.setItem("staydesk-visitor", owner);
  }
  return owner;
}
export async function api(
  hotel: string,
  op: string,
  args: Record<string, unknown> = {},
) {
  const startup = op === "start" || op === "dashboard";
  const pending = startup
    ? "The receptionist is still connecting. Please retry in a moment."
    : "Connection interrupted. Retry or check the dashboard before starting over.";
  let x;
  const body = JSON.stringify({ hotel, op, owner: visitor(), ...args });
  try {
    const res = await fetch("/api/desk", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body,
      signal: AbortSignal.timeout(startup ? 90000 : 18000),
      keepalive: op === "end",
    });
    if (
      !res.ok ||
      !res.headers.get("content-type")?.includes("application/json")
    )
      throw Error();
    x = await res.json();
    if (!x || typeof x !== "object") throw Error();
  } catch {
    throw Error(pending);
  }
  if (x.error) throw Error(x.error);
  return x;
}
export const clock = (time: number) =>
  new Date(time).toLocaleTimeString("en-US", {
    hour: "numeric",
    minute: "2-digit",
  });
export const timer = (n: number) =>
  String(Math.floor(n / 60)).padStart(2, "0") +
  ":" +
  String(n % 60).padStart(2, "0");

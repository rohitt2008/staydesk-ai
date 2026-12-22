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
  const res = await fetch("/api/desk", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ hotel, op, owner: visitor(), ...args }),
    signal: AbortSignal.timeout(14000),
    keepalive: op === "end",
  });
  if (!res.ok)
    throw Error(
      "Connection interrupted. Retry or check the dashboard before starting over.",
    );
  const x: any = await res.json();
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

import { z } from "zod";
import { hotels, greeting } from "./hotels";
import { respond } from "./session";
import { protect } from "./language";
import { Desk, seed, rows, search, type SQL } from "./tools";
const uuid = z.string().uuid();
const input = z
  .object({
    op: z.enum([
      "start",
      "turn",
      "end",
      "availability",
      "dashboard",
      "history",
      "metric",
      "resolve",
      "voice",
    ]),
    hotel: z.enum(["AZR", "PNE"]),
    owner: uuid,
    stay: search.optional(),
    call: uuid.optional(),
    key: uuid.optional(),
    message: z.string().trim().min(1).max(400).optional(),
    lang: z.enum(["en", "hi"]).default("en"),
    mode: z.enum(["Voice", "Chat"]).default("Chat"),
    audio: z.number().int().min(0).max(60000).optional(),
    interruption: z.number().int().min(0).max(60000).optional(),
  })
  .strict();
export type Credentials = {
  OPENAI_API_KEY?: string;
  LIVEKIT_URL?: string;
  LIVEKIT_API_KEY?: string;
  LIVEKIT_API_SECRET?: string;
};
export async function handle(db: SQL, body: unknown, env: Credentials = {}) {
  const check = input.safeParse(body);
  if (!check.success) return { error: "Invalid input" };
  const {
    op,
    owner,
    hotel,
    call,
    key,
    mode,
    message,
    lang,
    audio,
    interruption,
  } = check.data;
  const h = hotels.find((x) => x.id === hotel)!,
    now = Date.now();
  const query = (q: string, ...args: (string | number | null)[]) =>
    rows(db, q, ...args);
  const voice = !!(
    env.LIVEKIT_URL &&
    env.LIVEKIT_API_KEY &&
    env.LIVEKIT_API_SECRET
  );
  if (op === "availability") {
    const stay = check.data.stay;
    if (!stay) return { error: "Choose your stay dates and party size." };
    await seed(db, h);
    const options = await new Desk(db, owner, h, "").check_availability(stay);
    return { options };
  }
  if (op === "dashboard") {
    const [reservations, requests, calls, [stats], [counts], [tickets]] =
      await Promise.all([
        query(
          "SELECT id,kind,arrival,departure,people,price,name,status,created FROM reservations WHERE owner=? AND hotel=? ORDER BY created DESC LIMIT 100",
          owner,
          hotel,
        ),
        query(
          "SELECT id,room,summary,department,priority,status,time FROM requests WHERE owner=? AND hotel=? ORDER BY time DESC LIMIT 100",
          owner,
          hotel,
        ),
        query(
          "SELECT id,mode,started,updated,ended,rev FROM calls WHERE owner=? AND hotel=? AND (rev>0 OR mode=?) ORDER BY started DESC LIMIT 100",
          owner,
          hotel,
          "Voice",
        ),
        query(
          "SELECT count(*) AS turns,avg(t.ms) ms,avg(t.audio) audio,avg(t.interruption) interruption FROM turns t JOIN calls c ON t.call=c.id WHERE c.owner=? AND c.hotel=?",
          owner,
          hotel,
        ),
        query(
          "SELECT count(*) n, sum(mode='Voice') voice FROM calls WHERE owner=? AND hotel=? AND (rev>0 OR mode='Voice')",
          owner,
          hotel,
        ),
        query(
          "SELECT (SELECT count(*) FROM reservations WHERE owner=? AND hotel=? AND status='Confirmed') active, count(*) pending FROM requests WHERE owner=? AND hotel=? AND status='Pending'",
          owner,
          hotel,
          owner,
          hotel,
        ),
      ]);
    return {
      reservations,
      requests,
      calls,
      stats: { ...stats, ...counts, ...tickets },
    };
  }
  if (op === "resolve" && key) {
    await query(
      "UPDATE requests SET status='Resolved' WHERE id=? AND owner=? AND hotel=?",
      key,
      owner,
      hotel,
    );
    return { ok: true };
  }
  if (op === "start") {
    const [count] = await query(
      "SELECT count(*) n FROM calls WHERE owner=? AND started>?",
      owner,
      now - 3600000,
    );
    if (count.n >= 45)
      return { error: "Demo session limit reached. Try again in an hour." };
    await seed(db, h);
    const id = crypto.randomUUID();
    await query(
      "INSERT INTO calls VALUES (?,?,?,?,?,?,NULL,?,0)",
      id,
      owner,
      h.id,
      mode,
      now,
      now,
      "{}",
    );
    return { call: id, voice };
  }
  if (!call) return { error: "Open a new session" };
  const [c] = await query(
    "SELECT * FROM calls WHERE id=? AND owner=? AND hotel=?",
    call,
    owner,
    hotel,
  );
  if (!c) return { error: "Session not found" };
  if (op === "history")
    return {
      turns: (
        await query(
          "SELECT guest,response,tool,time,ms,audio,interruption FROM turns WHERE call=? ORDER BY time",
          call,
        )
      ).map((x) => ({ ...x, response: protect(JSON.parse(x.response).text) })),
    };
  if (op === "end") {
    await query(
      "UPDATE calls SET ended=?,state='{}' WHERE id=? AND ended IS NULL",
      now,
      call,
    );
    return { ok: true };
  }
  if (op === "metric" && key) {
    await query(
      "UPDATE turns SET audio=coalesce(audio,?),interruption=coalesce(interruption,?) WHERE call=? AND id=?",
      audio ?? null,
      interruption ?? null,
      call,
      key,
    );
    return { ok: true };
  }
  if (
    c.ended ||
    now - c.updated > 900000 ||
    c.rev >= 120 ||
    (c.mode === "Voice" && now - c.started > 600000)
  )
    return { error: "Session ended. Start a new conversation." };
  if (
    op === "voice" &&
    voice &&
    c.mode === "Voice" &&
    now - c.started < 60000
  ) {
    const { AccessToken, RoomConfiguration, RoomAgentDispatch } =
      await import("livekit-server-sdk");
    const room = "staydesk-" + call;
    const token = new AccessToken(env.LIVEKIT_API_KEY, env.LIVEKIT_API_SECRET, {
      identity: "guest-" + call,
      ttl: 120,
    });
    token.addGrant({
      roomJoin: true,
      room,
      canPublish: true,
      canSubscribe: true,
      canPublishData: false,
    });
    token.roomConfig = new RoomConfiguration({
      agents: [
        new RoomAgentDispatch({
          agentName: "aira",
          metadata: JSON.stringify({
            call,
            lang,
            hotel,
            owner,
            greeting: greeting(h, lang === "hi"),
          }),
        }),
      ],
    });
    return { url: env.LIVEKIT_URL, token: await token.toJwt() };
  }
  if (op !== "turn" || !key || !message) return { error: "Invalid action" };
  const [prev] = await query(
    "SELECT response FROM turns WHERE id=? AND call=?",
    key,
    call,
  );
  if (prev) return JSON.parse(prev.response);
  // Compare-and-swap the revision. Odd means a turn is currently being processed.
  if (c.rev % 2 && now - c.updated < 20000)
    return { error: "Aira is finishing your last request. Please retry." };
  const rev = c.rev + (c.rev % 2 ? 2 : 1);
  const lock = await query(
    "UPDATE calls SET rev=?,updated=? WHERE id=? AND rev=? AND ended IS NULL RETURNING id",
    rev,
    now,
    call,
    c.rev,
  );
  if (!lock.length)
    return { error: "Conversation changed. Retry your last message." };
  const state = JSON.parse(c.state);
  try {
    const start = Date.now();
    const result = await respond(
      new Desk(db, owner, h, call),
      state,
      message,
      lang,
      key,
      env.OPENAI_API_KEY,
    );
    const ms = Date.now() - start;
    await query(
      "INSERT INTO turns VALUES(?,?,?,?,?,?,?,NULL,NULL)",
      key,
      call,
      protect(message),
      JSON.stringify(result),
      result.tool,
      ms,
      now,
    );
    await query(
      "UPDATE calls SET state=?,rev=?,updated=?,mode=? WHERE id=? AND rev=? AND ended IS NULL",
      JSON.stringify(state),
      rev + 1,
      Date.now(),
      mode === "Voice" ? "Voice" : c.mode,
      call,
      rev,
    );
    return result;
  } catch (err) {
    await query(
      "UPDATE calls SET rev=? WHERE id=? AND rev=?",
      rev + 1,
      call,
      rev,
    );
    throw err;
  }
}
export async function endpoint(request: Request, db: SQL, env: Credentials) {
  const bad = (error: string, status: number) =>
    Response.json({ error }, { status });
  if (
    request.headers.get("sec-fetch-site") === "cross-site" ||
    request.headers.get("content-type")?.split(";")[0].trim().toLowerCase() !==
      "application/json"
  )
    return bad("Request rejected", 403);
  if (+(request.headers.get("content-length") || 0) > 4096)
    return bad("Message too large", 413);
  const raw = await request.arrayBuffer();
  if (raw.byteLength > 4096) return bad("Message too large", 413);
  let data: unknown;
  try {
    data = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(raw));
  } catch {
    return bad("Invalid JSON", 400);
  }
  try {
    const result = await handle(db, data, env);
    return Response.json(result, { headers: { "cache-control": "no-store" } });
  } catch {
    return bad(
      "I couldn’t verify that action. Please retry or check the dashboard.",
      503,
    );
  }
}

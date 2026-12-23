import { z } from "zod";
import { today, type Hotel, type Room } from "./hotels";
export type SQL = {
  prepare: (q: string) => {
    bind: (...args: (string | number | null)[]) => {
      all: () => Promise<{ results: any[] }>;
      run: () => Promise<unknown>;
    };
  };
};
export async function rows(
  db: SQL,
  q: string,
  ...args: (string | number | null)[]
) {
  return (
    await db
      .prepare(q)
      .bind(...args)
      .all()
  ).results;
}
const day = z
  .string()
  .regex(/^\d{4}-\d\d-\d\d$/)
  .refine(
    (s) =>
      Number.isFinite(Date.parse(s)) &&
      new Date(s).toISOString().slice(0, 10) === s,
  );
export const search = z
  .object({
    arrival: day,
    departure: day,
    people: z.number().int().min(1).max(4),
  })
  .refine(
    (s) => s.arrival >= today() && s.departure > s.arrival && nights(s) <= 30,
  );
const stay = z
  .object({
    name: z
      .string()
      .trim()
      .min(2)
      .max(48)
      .regex(/^[\p{L}\p{M} .'-]+$/u),
    pin: z.string().regex(/^\d{4}$/),
    kind: z.enum(["standard", "deluxe", "family"]),
  })
  .and(search);
export type Stay = z.infer<typeof stay>;
type Range = Pick<Stay, "arrival" | "departure" | "people">;
export const nights = (s: { arrival: string; departure: string }) =>
  (Date.parse(s.departure) - Date.parse(s.arrival)) / 86400000;
export function calculate_price(room: Room, s: Range) {
  search.parse(s);
  if (room.capacity < s.people) throw Error("capacity");
  return room.price * nights(s);
}
export function recommend_room(h: Hotel, n: number, pref: string) {
  return (
    h.rooms.find((r) => r.capacity >= n && r.id === pref) ||
    h.rooms.find((r) => r.capacity >= n)
  );
}
export async function seed(db: SQL, h: Hotel) {
  const items = h.rooms.flatMap((r, k) =>
    Array.from({ length: r.count }, (_, i) => {
      const num = 100 * (k + 1) + i + 1;
      return [h.id + num, h.id, r.id, num];
    }),
  );
  await db
    .prepare(
      "INSERT OR IGNORE INTO rooms VALUES " +
        items.map(() => "(?,?,?,?)").join(","),
    )
    .bind(...items.flat())
    .run();
}
// The overlap predicate uses half-open ranges so same-day turnover is allowed.
const free =
  " FROM rooms r WHERE r.hotel=? AND NOT EXISTS (SELECT 1 FROM reservations b WHERE b.owner=? AND b.room=r.id AND b.status='Confirmed' AND b.arrival<? AND b.departure>? AND b.id<>?)";
export class Desk {
  db: SQL;
  owner: string;
  h: Hotel;
  call: string;
  constructor(db: SQL, owner: string, h: Hotel, call: string) {
    this.db = db;
    this.owner = owner;
    this.h = h;
    this.call = call;
  }
  async check_availability(s: Range, exclude = "") {
    search.parse(s);
    const left = await rows(
      this.db,
      "SELECT kind,count(*) n" + free + " GROUP BY kind",
      this.h.id,
      this.owner,
      s.departure,
      s.arrival,
      exclude,
    );
    return this.h.rooms
      .filter((r) => r.capacity >= s.people)
      .map((r) => ({
        ...r,
        left: Number(left.find((x) => x.kind === r.id)?.n || 0),
        total: calculate_price(r, s),
      }));
  }
  async get_reservation(id: string, pin: string) {
    if (!/^\d{4}$/.test(pin)) return;
    return (
      await rows(
        this.db,
        "SELECT * FROM reservations WHERE id=? AND hotel=? AND owner=? AND pin=?",
        id,
        this.h.id,
        this.owner,
        pin,
      )
    )[0];
  }
  async create_reservation(input: Stay, key: string) {
    const s = stay.parse(input),
      h = this.h,
      r = h.rooms.find((r) => r.id === s.kind)!,
      total = calculate_price(r, s);
    const id = h.id + "-" + Math.floor(100000 + Math.random() * 900000);
    // SQLite serializes these writes. Selection, duplicate check and insert share one statement.
    await this.db
      .prepare(
        "INSERT OR IGNORE INTO reservations SELECT ?,?,?,r.id,?,?,?,?,?,?,?,'Confirmed',?,?,1" +
          free +
          " AND r.kind=? AND NOT EXISTS (SELECT 1 FROM reservations WHERE owner=? AND hotel=? AND status='Confirmed' AND pin=? AND lower(name)=lower(?) AND arrival<? AND departure>?) ORDER BY r.number LIMIT 1",
      )
      .bind(
        id,
        h.id,
        this.owner,
        s.kind,
        s.arrival,
        s.departure,
        s.people,
        total,
        s.name,
        s.pin,
        Date.now(),
        key,
        h.id,
        this.owner,
        s.departure,
        s.arrival,
        "",
        s.kind,
        this.owner,
        h.id,
        s.pin,
        s.name,
        s.departure,
        s.arrival,
      )
      .run();
    return (
      await rows(
        this.db,
        "SELECT * FROM reservations WHERE owner=? AND mutation=?",
        this.owner,
        key,
      )
    )[0];
  }
  async modify_reservation(
    input: Stay,
    id: string,
    version: number,
    key: string,
  ) {
    const s = stay.parse(input),
      h = this.h,
      total = calculate_price(
        h.rooms.find((r) => r.id === s.kind)!,
        s,
      );
    const select =
      "SELECT r.id" + free + " AND r.kind=? ORDER BY r.number LIMIT 1";
    const filter = [h.id, this.owner, s.departure, s.arrival, id, s.kind];
    await this.db
      .prepare(
        "UPDATE reservations SET room=(" +
          select +
          "), kind=?,arrival=?,departure=?,people=?,price=?,version=version+1,mutation=? WHERE id=? AND hotel=? AND owner=? AND pin=? AND version=? AND status='Confirmed' AND EXISTS(" +
          select +
          ") AND NOT EXISTS (SELECT 1 FROM reservations other WHERE other.id<>reservations.id AND other.owner=reservations.owner AND other.hotel=reservations.hotel AND other.status='Confirmed' AND other.pin=reservations.pin AND lower(other.name)=lower(reservations.name) AND other.arrival<? AND other.departure>?)",
      )
      .bind(
        ...filter,
        s.kind,
        s.arrival,
        s.departure,
        s.people,
        total,
        key,
        id,
        h.id,
        this.owner,
        s.pin,
        version,
        ...filter,
        s.departure,
        s.arrival,
      )
      .run();
    return (
      await rows(
        this.db,
        "SELECT * FROM reservations WHERE owner=? AND mutation=?",
        this.owner,
        key,
      )
    )[0];
  }
  async cancel_reservation(
    id: string,
    pin: string,
    version: number,
    key: string,
  ) {
    await this.db
      .prepare(
        "UPDATE reservations SET status='Cancelled',version=version+1,mutation=? WHERE owner=? AND id=? AND pin=? AND hotel=? AND version=? AND status='Confirmed'",
      )
      .bind(key, this.owner, id, pin, this.h.id, version)
      .run();
    return (
      await rows(
        this.db,
        "SELECT * FROM reservations WHERE owner=? AND mutation=?",
        this.owner,
        key,
      )
    )[0];
  }
  async create_service_request(
    summary: string,
    room: string,
    key: string,
    urgent = false,
  ) {
    const staff = urgent || room === "Front desk";
    if (
      !staff &&
      !(
        await rows(
          this.db,
          "SELECT id FROM rooms WHERE hotel=? AND number=?",
          this.h.id,
          room,
        )
      ).length
    )
      return false;
    await this.db
      .prepare(
        "INSERT OR IGNORE INTO requests VALUES(?,?,?,?,?,?,?,'Pending',?,?)",
      )
      .bind(
        key,
        this.owner,
        this.h.id,
        room,
        summary.slice(0, 280),
        urgent ? "Urgent" : "Normal",
        staff ? "Front desk" : "Housekeeping",
        Date.now(),
        this.call,
      )
      .run();
    return true;
  }
  async escalate_to_staff(summary: string, key: string, urgent = false) {
    return this.create_service_request(summary, "Front desk", key, urgent);
  }
}

"use client";
import { useEffect, useState } from "react";
import {
  CalendarCheck,
  Headphones,
  BellRing,
  Clock,
  Search,
  ArrowRight,
  History,
} from "lucide-react";
import { fmt, money, type Hotel } from "../agent/hotels";
import { api, clock, timer } from "./client";
import Dialog from "./dialog";
import { CalendarLink, RoomPhoto } from "./stay";
const latency = (n: number | null) =>
  n == null
    ? "—"
    : n < 1000
      ? Math.round(n) + " ms"
      : (n / 1000).toFixed(2) + " s";
export default function Dashboard({
  hotel: h,
  onOpen,
  onManage,
  busy,
  active,
  end,
}: {
  hotel: Hotel;
  onOpen: () => void;
  onManage: (message: string) => void;
  busy: boolean;
  active: boolean;
  end: () => void;
}) {
  const [data, setData] = useState<any>(),
    [error, setError] = useState(""),
    [history, setHistory] = useState<any[] | null>(null);
  const [revision, reload] = useState(0);
  useEffect(() => {
    let disposed = false;
    let timer: ReturnType<typeof setTimeout>;
    async function poll() {
      try {
        const snapshot = await api(h.id, "dashboard");
        if (disposed) return;
        setData(snapshot);
        setError("");
      } catch {
        if (!disposed) setError("Couldn’t sync. Retrying…");
      } finally {
        if (!disposed) timer = setTimeout(poll, 6500);
      }
    }
    void poll();
    return () => {
      disposed = true;
      clearTimeout(timer);
    };
  }, [h.id, revision]);
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("All");
  const [booking, setBooking] = useState("");
  const [pendingOnly, setPendingOnly] = useState(false);
  const stats = data?.stats;
  const reservations = data?.reservations || [];
  const visible = reservations.filter(
    (b: any) =>
      (status === "All" || status === b.status) &&
      [b.id, b.name, b.kind, b.arrival, b.departure]
        .join(" ")
        .toLowerCase()
        .includes(query.trim().toLowerCase()),
  );
  const selected = reservations.find((b: any) => b.id === booking);
  const requests =
    data?.requests.filter((r: any) => !pendingOnly || r.status === "Pending") ||
    [];
  return (
    <section className="dashboard">
      <div className="roomHead">
        <div>
          <h1>Dashboard</h1>
          <p className="subtle">{h.name} · Your demo activity</p>
        </div>
        <div>
          {active && (
            <button className="secondary" onClick={end}>
              End call
            </button>
          )}
          <button className="primary" onClick={onOpen}>
            <Headphones />
            {active ? "Return to call" : "Open receptionist"}
          </button>
        </div>
      </div>
      {error && <p role="alert">{error}</p>}
      {!data ? (
        <p>Loading dashboard…</p>
      ) : (
        <>
          <div className="metrics">
            {[
              [<Headphones key="a" />, "Voice calls", stats.voice || 0],
              [<CalendarCheck key="b" />, "Active bookings", stats.active],
              [<BellRing key="c" />, "Open requests", stats.pending],
              [<Clock key="d" />, "Avg. voice response", latency(stats.audio)],
            ].map(([icon, k, value]) => (
              <div key={k} className="panel">
                <span>
                  {icon}
                  {k}
                </span>
                <b>{value}</b>
              </div>
            ))}
          </div>
          <section className="panel table">
            <div className="table-heading">
              <h2>Reservations</h2>
              {!!reservations.length && (
                <div className="filters">
                  <label>
                    <Search />
                    <input
                      type="search"
                      placeholder="Search stays"
                      aria-label="Search reservations"
                      value={query}
                      onChange={(e) => setQuery(e.target.value)}
                    />
                  </label>
                  <select
                    aria-label="Filter reservations"
                    value={status}
                    onChange={(e) => setStatus(e.target.value)}
                  >
                    <option value="All">All statuses</option>
                    <option>Confirmed</option>
                    <option>Cancelled</option>
                  </select>
                </div>
              )}
            </div>
            {!reservations.length ? (
              <p>
                Ask Aira for a room this weekend. Confirmed bookings appear
                here.
              </p>
            ) : !visible.length ? (
              <p>
                No matching reservations.{" "}
                <button
                  onClick={() => {
                    setQuery("");
                    setStatus("All");
                  }}
                >
                  Clear filters
                </button>
              </p>
            ) : (
              <div className="stayList">
                <div className="stayRow labels">
                  <span>Booking</span>
                  <span>Room</span>
                  <span>Stay dates</span>
                  <span>Total</span>
                  <span>Status</span>
                </div>
                {visible.map((b: any) => (
                  <button
                    key={b.id}
                    className="stayRow"
                    onClick={() => setBooking(b.id)}
                  >
                    <span>
                      <b>{b.id}</b>
                      <small>{b.name}</small>
                    </span>
                    <span>
                      {h.rooms.find((r) => r.id === b.kind)?.label}
                      <small>
                        {b.people} {b.people === 1 ? "guest" : "guests"}
                      </small>
                    </span>
                    <span>
                      {fmt(b.arrival)} – {fmt(b.departure)}
                    </span>
                    <b>{money(b.price)}</b>
                    <span className={"badge " + b.status}>{b.status}</span>
                    <ArrowRight />
                  </button>
                ))}
              </div>
            )}
          </section>
          {selected && (
            <Dialog onClose={() => setBooking("")}>
              <RoomPhoto room={h.rooms.find((r) => r.id === selected.kind)!} />
              <h2 id="dialog-title">
                {selected.id}{" "}
                <span className={"badge " + selected.status}>
                  {selected.status}
                </span>
              </h2>
              <p>
                {selected.name} ·{" "}
                {h.rooms.find((r) => r.id === selected.kind)?.label} ·{" "}
                {selected.people} guests
              </p>
              <div className="row">
                <span>Check-in</span>
                <b>
                  {fmt(selected.arrival)} · {h.arrive}
                </b>
              </div>
              <div className="row">
                <span>Check-out</span>
                <b>
                  {fmt(selected.departure)} · {h.leave}
                </b>
              </div>
              <div className="row">
                <span>Stay total</span>
                <b>{money(selected.price)}</b>
              </div>
              {selected.status === "Confirmed" && (
                <>
                  <CalendarLink h={h} stay={selected} id={selected.id} />
                  <p>
                    Aira will verify your four demo digits and ask for
                    confirmation before changing the booking.
                  </p>
                  <div className="filters">
                    <button
                      className="primary"
                      disabled={busy}
                      onClick={() => onManage("Modify booking " + selected.id)}
                    >
                      Modify stay
                    </button>
                    <button
                      className="secondary danger"
                      disabled={busy}
                      onClick={() => onManage("Cancel booking " + selected.id)}
                    >
                      Cancel stay
                    </button>
                  </div>
                </>
              )}
            </Dialog>
          )}
          <div className="columns">
            <section className="panel table">
              <div className="table-heading">
                <h2>Guest requests</h2>
                {!!data.requests.length && (
                  <button
                    className="filterRequests"
                    onClick={() => setPendingOnly(!pendingOnly)}
                  >
                    {pendingOnly ? "Show all" : "Open only"}
                  </button>
                )}
              </div>
              {pendingOnly && !!data.requests.length && !requests.length && (
                <p>All requests have been resolved.</p>
              )}
              {!data.requests.length && (
                <p>Ask for extra towels in room 204 to create a ticket.</p>
              )}
              {requests.map((r: any) => (
                <div key={r.id} className="row ticket">
                  <div>
                    <b>
                      {r.department}
                      {r.room !== "Front desk" ? " · Room " + r.room : ""}
                    </b>
                    <p>{r.summary}</p>
                    <small className={r.priority}>
                      {r.priority} · {new Date(r.time).toLocaleString()}
                    </small>
                  </div>
                  {r.status === "Pending" ? (
                    <button
                      className="secondary"
                      onClick={async () => {
                        try {
                          await api(h.id, "resolve", { key: r.id });
                          reload((n) => n + 1);
                        } catch {
                          setError("Couldn’t update ticket. Try again.");
                        }
                      }}
                    >
                      Resolve
                    </button>
                  ) : (
                    <span className="badge">Resolved</span>
                  )}
                </div>
              ))}
            </section>
            <section className="panel table">
              <h2>Conversation history</h2>
              {!data.calls.length && (
                <p>Voice and text conversations will appear here.</p>
              )}
              {data.calls.map((c: any) => (
                <button
                  className="row convo"
                  key={c.id}
                  onClick={async () => {
                    try {
                      setHistory(
                        (await api(h.id, "history", { call: c.id })).turns,
                      );
                    } catch {
                      setError("Couldn’t load transcript.");
                    }
                  }}
                >
                  <div>
                    <b>
                      {c.mode} · {Math.floor(c.rev / 2)} turns
                    </b>
                    <small>{new Date(c.started).toLocaleString()}</small>
                  </div>
                  <span>
                    {timer(
                      Math.max(
                        0,
                        Math.floor(((c.ended || c.updated) - c.started) / 1000),
                      ),
                    )}{" "}
                    <History />
                  </span>
                </button>
              ))}
            </section>
          </div>
          <p className="subtle">
            Average server processing {latency(stats.ms)} · Interruption to
            final transcript {latency(stats.interruption)} · Voice response uses
            browser speech-end and playback-start events when available.
          </p>
        </>
      )}
      {history && (
        <Dialog onClose={() => setHistory(null)}>
          <h2 id="dialog-title">Conversation</h2>
          {!history.length && <p>No recorded turns.</p>}
          {history.map((r, i) => (
            <div className="past" key={i}>
              <p>
                <b>You</b> · {r.guest}
              </p>
              <p>
                <b>Aira</b> · {r.response}
              </p>
              <small>
                {r.tool} · {latency(r.ms)} · {clock(r.time)}
              </small>
            </div>
          ))}
        </Dialog>
      )}
    </section>
  );
}

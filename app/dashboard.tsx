"use client";
import { useEffect, useState } from "react";
import {
  CalendarCheck,
  Headphones,
  BellRing,
  Clock,
  X,
  History,
} from "lucide-react";
import { fmt, money, type Hotel } from "../agent/hotels";
import { api, clock, timer } from "./client";
const latency = (n: number | null) =>
  n == null
    ? "—"
    : n < 1000
      ? Math.round(n) + " ms"
      : (n / 1000).toFixed(2) + " s";
export default function Dashboard({
  hotel: h,
  onOpen,
  active,
  end,
}: {
  hotel: Hotel;
  onOpen: () => void;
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
  const stats = data?.stats;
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
            <h2>Reservations</h2>
            {data.reservations.length ? (
              <div className="scroll">
                <table>
                  <thead>
                    <tr>
                      {[
                        "Booking",
                        "Guest",
                        "Room",
                        "Check-in",
                        "Check-out",
                        "Total",
                        "Status",
                      ].map((x) => (
                        <th key={x}>{x}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {data.reservations.map((b: any) => (
                      <tr key={b.id}>
                        <td>
                          <b>{b.id}</b>
                        </td>
                        <td>{b.name}</td>
                        <td>
                          {h.rooms.find((r) => r.id === b.kind)?.label} ·{" "}
                          {b.people}
                        </td>
                        <td>{fmt(b.arrival)}</td>
                        <td>{fmt(b.departure)}</td>
                        <td>{money(b.price)}</td>
                        <td>
                          <span className={"badge " + b.status}>
                            {b.status}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p>
                Confirmed stays will appear here. Ask Aira for a room this
                weekend.
              </p>
            )}
          </section>
          <div className="columns">
            <section className="panel table">
              <h2>Guest requests</h2>
              {!data.requests.length && (
                <p>Ask for extra towels in room 204 to create a ticket.</p>
              )}
              {data.requests.map((r: any) => (
                <div key={r.id} className="row ticket">
                  <div>
                    <b>
                      {r.department}
                      {r.room !== "Front desk" ? " · Room " + r.room : ""}
                    </b>
                    <p>{r.summary}</p>
                    <small>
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
        <div className="backdrop above" onClick={() => setHistory(null)}>
          <section className="modal panel" onClick={(e) => e.stopPropagation()}>
            <button
              className="icon"
              aria-label="Close history"
              onClick={() => setHistory(null)}
            >
              <X />
            </button>
            <h2>Conversation</h2>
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
          </section>
        </div>
      )}
    </section>
  );
}

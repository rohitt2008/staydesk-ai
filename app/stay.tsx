import { useEffect, useState } from "react";
import {
  ArrowRight,
  CalendarCheck2,
  CalendarPlus,
  Check,
  ChevronRight,
  Copy,
  LoaderCircle,
  Minus,
  Plus,
  UsersRound,
} from "lucide-react";
import { api } from "./client";
import {
  today,
  shift,
  money,
  fmt,
  type Hotel,
  type Room,
} from "../agent/hotels";
import type { Itinerary, Quote } from "../agent/session";
import { calendarFile } from "./calendar";

export function RoomPhoto({ room }: { room: Room }) {
  return <span aria-hidden className={"roomPic " + room.id} />;
}
export function CalendarLink({
  h,
  id,
  stay,
  hi = false,
}: {
  h: Hotel;
  id: string;
  stay: Itinerary;
  hi?: boolean;
}) {
  return (
    <a
      className="calendar"
      href={
        "data:text/calendar;charset=utf-8," +
        encodeURIComponent(calendarFile(h, id, stay))
      }
      download={id + ".ics"}
    >
      <CalendarPlus />
      {hi ? "कैलेंडर में जोड़ें" : "Add to calendar"}
    </a>
  );
}
export function Receipt({
  h,
  id,
  stay,
  hi,
}: {
  h: Hotel;
  id?: string;
  stay: Itinerary;
  hi: boolean;
}) {
  const [copied, setCopied] = useState(false);
  const room = h.rooms.find((r) => r.id === stay.kind)!;
  const days =
    (Date.parse(stay.departure) - Date.parse(stay.arrival)) / 86400000;
  return (
    <section className="receipt">
      <div>
        <RoomPhoto room={room} />
        <div>
          <b>{room.label}</b>
          <small>
            {fmt(stay.arrival)} – {fmt(stay.departure)}
          </small>
          <small>
            {days} {hi ? "रात" : days === 1 ? "night" : "nights"} ·{" "}
            {stay.people}{" "}
            {hi ? "मेहमान" : stay.people === 1 ? "guest" : "guests"}
          </small>
        </div>
        <strong>{money(stay.price)}</strong>
      </div>
      {id && (
        <div className="receiptFoot">
          <button
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(id);
                setCopied(true);
                setTimeout(() => setCopied(false), 1800);
              } catch {
                window.prompt(hi ? "बुकिंग आईडी" : "Copy booking ID", id);
              }
            }}
          >
            {copied ? <Check /> : <Copy />}
            {copied ? (hi ? "कॉपी किया" : "Copied") : id}
          </button>
          <CalendarLink h={h} stay={stay} id={id} hi={hi} />
        </div>
      )}
    </section>
  );
}

export function StayFinder({
  h,
  hi,
  selected,
  send,
  busy,
}: {
  h: Hotel;
  hi: boolean;
  selected?: Room;
  send: (s: string) => void;
  busy: boolean;
}) {
  const t = (a: string, b: string) => (hi ? b : a);
  const now = today();
  const weekend = shift(now, (6 - new Date(now).getUTCDay() + 7) % 7);
  const [arrival, setArrival] = useState(weekend),
    [departure, setDeparture] = useState(shift(weekend, 2)),
    [people, setPeople] = useState(2);
  const [retry, refresh] = useState(0);
  const [results, setResults] = useState<{
    key: string;
    options?: Quote[];
    error?: string;
  }>();
  const days = (Date.parse(departure) - Date.parse(arrival)) / 86400000;
  const valid =
    arrival >= now && departure <= "2099-12-31" && days > 0 && days <= 30;
  const key = [h.id, arrival, departure, people, retry].join("/");
  const data = results?.key === key ? results : null;
  useEffect(() => {
    if (!valid) return;
    let current = true;
    const timer = setTimeout(async () => {
      try {
        const r = await api(h.id, "availability", {
          stay: { arrival, departure, people },
        });
        if (current) setResults({ key, options: r.options });
      } catch {
        if (current)
          setResults({
            key,
            error: t(
              "Couldn’t check rates. Please try again.",
              "कमरे की जानकारी नहीं मिली।",
            ),
          });
      }
    }, 170);
    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [key, valid, arrival, departure, people, h.id]);
  function choose(r: Room) {
    send(
      t(
        "I’d like a " +
          r.label +
          " from " +
          arrival +
          " to " +
          departure +
          " for " +
          people +
          (people === 1 ? " guest." : " guests."),
        arrival +
          " से " +
          departure +
          " तक " +
          people +
          " मेहमान के लिए " +
          r.label +
          " चाहिए।",
      ),
    );
  }
  const preferred = data?.options?.find((r) => r.id === selected?.id);
  const choices = preferred
    ? [preferred, ...data!.options!.filter((r) => r !== preferred)]
    : data?.options;
  return (
    <>
      {selected && <RoomPhoto room={selected} />}
      <h2 id="dialog-title">
        {selected?.label || t("Find a room", "कमरा खोजें")}
      </h2>
      <p>
        {selected
          ? selected.detail +
            " · " +
            money(selected.price) +
            t(" / night", " प्रति रात")
          : h.name + " · " + h.city}
      </p>
      <div className="presets">
        {[
          [weekend, 2, t("This weekend", "इस वीकेंड")],
          [shift(now, 1), 1, t("Tomorrow", "कल")],
          [shift(weekend, 7), 2, t("Next weekend", "अगले वीकेंड")],
        ].map(([d, n, l]) => (
          <button
            key={l}
            aria-pressed={arrival === d && departure === shift(String(d), +n)}
            onClick={() => {
              setArrival(String(d));
              setDeparture(shift(String(d), +n));
            }}
          >
            {l}
          </button>
        ))}
      </div>
      <div className="dates">
        <label>
          {t("Check-in", "चेक-इन")}
          <input
            type="date"
            aria-label="Check-in"
            value={arrival}
            min={now}
            max="2099-12-01"
            onChange={(e) => {
              const d = e.target.value;
              setArrival(d);
              if (
                d &&
                (d >= departure ||
                  Date.parse(departure) - Date.parse(d) > 30 * 86400000)
              )
                setDeparture(shift(d, valid ? days : 2));
            }}
          />
        </label>
        <label>
          {t("Check-out", "चेक-आउट")}
          <input
            type="date"
            aria-label="Check-out"
            value={departure}
            min={shift(arrival || now, 1)}
            max={shift(arrival || now, 30)}
            onChange={(e) => setDeparture(e.target.value)}
          />
        </label>
      </div>
      <div className="guests">
        <UsersRound />
        {t("Guests", "मेहमान")}
        <button
          aria-label="Remove a guest"
          disabled={people === 1}
          onClick={() => setPeople((p) => p - 1)}
        >
          <Minus />
        </button>
        <b>{people}</b>
        <button
          aria-label="Add a guest"
          disabled={people === 4}
          onClick={() => setPeople((p) => p + 1)}
        >
          <Plus />
        </button>
      </div>
      <section className="availability" aria-live="polite">
        {!valid ? (
          <p>
            {t(
              "Choose 1–30 nights, starting today or later.",
              "आज या आगे की 1–30 रातें चुनें।",
            )}
          </p>
        ) : !data ? (
          <p>
            <LoaderCircle className="spin" />{" "}
            {t("Checking availability…", "उपलब्धता देख रहे हैं…")}
          </p>
        ) : data.error ? (
          <p>
            {data.error}{" "}
            <button onClick={() => refresh((n) => n + 1)}>
              {t("Retry", "फिर कोशिश करें")}
            </button>
          </p>
        ) : (
          <>
            <h3>
              <CalendarCheck2 />
              {t(
                "Total for " + days + (days === 1 ? " night" : " nights"),
                days + " रात का कुल किराया",
              )}{" "}
              · {t("Breakfast included", "नाश्ता शामिल")}
            </h3>
            {selected && !preferred && (
              <p>
                {t(
                  "This room fits up to " +
                    selected.capacity +
                    ". Here’s a larger option.",
                  "आपके लिए बड़ा कमरा उपलब्ध है।",
                )}
              </p>
            )}
            {choices?.map((r) => (
              <button
                className="quote"
                key={r.id}
                disabled={busy || !r.left}
                onClick={() => choose(r)}
              >
                <RoomPhoto room={r} />
                <span>
                  {r.label}
                  <small>
                    {r.left
                      ? r.left + t(" available", " उपलब्ध")
                      : t("Sold out", "अनुपलब्ध")}
                  </small>
                </span>
                <b>{money(r.total)}</b>
                {r.id === selected?.id ? <ArrowRight /> : <ChevronRight />}
              </button>
            ))}
            <small>
              {t(
                "Select a room to continue with Aira. You’ll review before confirming.",
                "आयरा के साथ आगे बढ़ने के लिए कमरा चुनें।",
              )}
            </small>
          </>
        )}
      </section>
    </>
  );
}

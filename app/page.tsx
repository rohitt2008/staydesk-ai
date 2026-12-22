"use client";
import { useState, useRef, useEffect, type ReactNode } from "react";
import {
  AudioLines,
  LayoutDashboard,
  ChevronDown,
  Phone,
  PhoneOff,
  Volume2,
  VolumeX,
  Mic,
  MicOff,
  CirclePlay,
  MessageSquareText,
  RotateCcw,
  Expand,
  Shrink,
  SendHorizontal,
  Globe2,
  CalendarDays,
  Waves,
  ConciergeBell,
  UserRound,
  UsersRound,
  Info,
  X,
  Check,
  CheckCheck,
  LoaderCircle,
} from "lucide-react";
import { hotels, greeting, money, policies, today } from "../agent/hotels";
import type { Reply } from "../agent/session";
import { api, clock, timer } from "./client";
import { Voice, spoken } from "./voice";
import Dashboard from "./dashboard";
const bars = [8, 17, 30, 22, 42, 62, 34, 18, 39, 52, 28, 15, 8];
function Wave({ logo = false }: { logo?: boolean }) {
  return (
    <span className={logo ? "mark" : "sound"} aria-hidden>
      {(logo ? [12, 25, 36, 21, 11] : bars).map((h, i) => (
        <i
          key={i}
          style={{ height: h + "px", animationDelay: -i * 0.17 + "s" }}
        />
      ))}
    </span>
  );
}
function IconButton({
  label,
  children,
  action,
  disabled = false,
}: {
  label: string;
  children: ReactNode;
  action: () => void;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      className="icon"
      onClick={action}
      disabled={disabled}
      title={label}
      aria-label={label}
    >
      {children}
    </button>
  );
}
type Line = { guest?: boolean; time: number; text: string; data?: Reply };
const now = () => Date.now();
export default function Page() {
  const [idx, setIndex] = useState(0),
    h = hotels[idx];
  const [view, setView] = useState("desk"),
    [menu, setMenu] = useState(""),
    [modal, setModal] = useState(""),
    [expanded, setExpanded] = useState(false);
  const [lang, setLang] = useState("en"),
    hi = lang === "hi";
  const [lines, setLines] = useState<Line[]>([]),
    [draft, setDraft] = useState(""),
    [partial, setPartial] = useState(""),
    [status, setStatus] = useState("Available"),
    [elapsed, setElapsed] = useState(0);
  const [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [mute, setMute] = useState(false),
    [silent, setSilent] = useState(false),
    [active, setActive] = useState(false),
    [welcome, setWelcome] = useState(0);
  const [retry, setRetry] = useState<{ text: string; key: string } | null>(
    null,
  );
  const speech = useRef<Voice | null>(null),
    session = useRef(""),
    opening = useRef<Promise<{ call: string; voice: boolean }> | null>(null),
    stream = useRef<HTMLDivElement>(null),
    sending = useRef(false),
    generation = useRef(0),
    language = useRef(lang);
  const last = lines.at(-1)?.data;
  const [slowStart, setSlowStart] = useState(false);
  const connecting = (busy || status === "Connecting") && !session.current;
  useEffect(() => {
    if (!connecting) {
      setSlowStart(false);
      return;
    }
    const id = setTimeout(() => {
      if (!session.current) setSlowStart(true);
    }, 3500);
    return () => clearTimeout(id);
  }, [connecting, idx]);
  function playLine(line: Line) {
    if (!window.speechSynthesis) {
      setError("Speech playback is unavailable in this browser.");
      return;
    }
    const syn = window.speechSynthesis;
    if (syn.speaking) {
      syn.cancel();
      return;
    }
    const voice = new SpeechSynthesisUtterance(spoken(line.text));
    voice.lang = (line.data?.hi ?? hi) ? "hi-IN" : "en-IN";
    voice.onerror = (e) => {
      if (!["interrupted", "canceled"].includes(e.error))
        setError("This browser could not play the selected voice.");
    };
    syn.speak(voice);
  }
  const [date, setDate] = useState("");
  const trans = (a: string, b: string) => (hi ? b : a);
  const add = (text: string, data?: Reply) =>
    setLines((old) => [...old, { text, guest: !data, time: now(), data }]);
  const closeVoice = () => {
    window.speechSynthesis?.cancel();
    speech.current?.close();
    speech.current = null;
    setActive(false);
    setStatus("Available");
    setPartial("");
    setElapsed(0);
    setMute(false);
  };
  function end() {
    closeVoice();
    if (session.current)
      api(h.id, "end", { call: session.current }).catch(() => {});
    session.current = "";
    opening.current = null;
    generation.current++;
    sending.current = false;
    setBusy(false);
  }
  function reset() {
    end();
    setWelcome(now());
    setError("");
    setRetry(null);
    setLines([]);
    setDraft("");
    setModal("");
    setMenu("");
    setDate("");
  }
  useEffect(() => {
    setWelcome(now());
    const down = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setModal("");
        setMenu("");
        setExpanded(false);
      }
    };
    const gone = () => {
      if (session.current)
        api(h.id, "end", { call: session.current }).catch(() => {});
      session.current = "";
      opening.current = null;
      generation.current++;
      sending.current = false;
      setBusy(false);
      closeVoice();
    };
    const offline = () => {
      closeVoice();
      setError("Offline. Reconnect to continue your conversation.");
    };
    window.addEventListener("offline", offline);
    window.addEventListener("pagehide", gone);
    window.addEventListener("keydown", down);
    return () => {
      window.removeEventListener("pagehide", gone);
      window.removeEventListener("offline", offline);
      window.removeEventListener("keydown", down);
    };
  }, [idx]);
  useEffect(() => {
    if (!active) return;
    const start = now();
    const id = setInterval(() => {
      const sec = Math.floor((now() - start) / 1000);
      setElapsed(sec);
      if (sec >= 590) {
        end();
        setError(
          "The demo call limit is 10 minutes. Start a new call to continue.",
        );
      }
    }, 500);
    return () => clearInterval(id);
  }, [active]);
  useEffect(() => {
    const el = stream.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [lines, partial, busy, expanded, view, error, slowStart]);
  async function open(mode: string) {
    if (session.current) return { call: session.current, voice: false };
    if (opening.current) return opening.current;
    const run = generation.current;
    const start = api(h.id, "start", { mode }).then((x) => {
      if (run !== generation.current) {
        void api(h.id, "end", { call: x.call }).catch(() => {});
        throw Error("Conversation closed");
      }
      session.current = x.call;
      return x;
    });
    opening.current = start;
    try {
      return await start;
    } finally {
      if (opening.current === start) opening.current = null;
    }
  }
  async function send(value: string, id?: string, at = 0, barge?: number) {
    const text = value.trim();
    if (!text || sending.current) return;
    if (!speech.current) window.speechSynthesis?.cancel();
    const run = generation.current;
    sending.current = true;
    setBusy(true);
    setMenu("");
    setModal("");
    setError("");
    setDate("");
    setRetry(null);
    speech.current?.interrupt();
    setPartial("");
    setDraft("");
    if (!id) add(text);
    const key = id || crypto.randomUUID();
    try {
      const mode = speech.current ? "Voice" : "Chat";
      const { call } = await open(mode);
      if (run !== generation.current) return;
      const reply: Reply = await api(h.id, "turn", {
        call,
        mode,
        message: text,
        lang: language.current,
        key,
      });
      if (run !== generation.current) return;
      add(reply.text, reply);
      if (barge !== undefined)
        api(h.id, "metric", { call, key, interruption: barge }).catch(() => {});
      speech.current?.speak(reply.text, reply.hi, key, at);
    } catch (e: any) {
      if (run === generation.current) {
        setError(e.message || "Please retry.");
        setRetry({ text, key });
      }
    } finally {
      if (run === generation.current) {
        sending.current = false;
        setBusy(false);
      }
    }
  }
  async function startCall() {
    window.speechSynthesis?.cancel();
    setError("");
    setMenu("");
    setActive(true);
    setElapsed(0);
    setStatus("Connecting");
    const voice = new Voice({
      status: setStatus,
      interim: setPartial,
      say: (s, e, b) => send(s, undefined, e, b),
      error: (m) => {
        if (speech.current !== voice) return;
        closeVoice();
        setError(m);
      },
      metric: (key, audio) =>
        api(h.id, "metric", { call: session.current, key, audio }).catch(
          () => {},
        ),
      remote: (q, r) => {
        setPartial("");
        add(q);
        add(r.text, r);
      },
    });
    speech.current = voice;
    voice.muted = mute;
    voice.silent = silent;
    try {
      const { call, voice: remote } = await open("Voice");
      if (!voice.active || speech.current !== voice) return;
      if (remote) {
        const token = await api(h.id, "voice", { call, lang });
        if (voice.active && speech.current === voice)
          await voice.connect(token.url, token.token);
      } else
        voice.start(
          lang,
          lines.length
            ? trans("I’m listening.", "मैं सुन रही हूँ।")
            : greeting(h, hi),
        );
    } catch (e: any) {
      if (speech.current !== voice) return;
      closeVoice();
      setError(e.message || "Please type below to continue.");
    }
  }
  function flipMic() {
    setMute(!mute);
    speech.current?.toggle(!mute, silent);
  }
  function flipSound() {
    setSilent(!silent);
    speech.current?.toggle(mute, !silent);
  }
  const go = (v: string) => {
    setView(v);
    setExpanded(false);
    setMenu("");
    setModal("");
  };
  const toggle = (m: string) => setMenu(menu === m ? "" : m);
  const topStatus = busy ? "Thinking" : status;
  const quick = [
    {
      icon: <CalendarDays />,
      title: trans("Check room availability", "कमरा देखें"),
      q: trans(
        "Do you have a room for two this weekend?",
        "इस वीकेंड दो लोगों के लिए कमरा चाहिए।",
      ),
    },
    {
      icon: <Waves />,
      title: trans("Explore amenities", "सुविधाएँ"),
      q: trans("What amenities do you offer?", "यहाँ क्या सुविधाएं हैं?"),
    },
    {
      icon: <ConciergeBell />,
      title: trans("Request housekeeping", "हाउसकीपिंग"),
      q: trans("Can I request housekeeping?", "मुझे हाउसकीपिंग चाहिए।"),
    },
  ];
  const selection = h.rooms.find((r) => r.id === modal);
  return (
    <div
      className="site"
      onClick={(e) => {
        if (!(e.target as Element).closest(".picker")) setMenu("");
      }}
    >
      <header>
        <div className="bound header">
          <button className="brand" onClick={() => go("desk")}>
            <Wave logo />
            <span>
              StayDesk <em>AI</em>
            </span>
          </button>
          <nav>
            {[
              ["desk", "Receptionist"],
              ["dashboard", "Dashboard"],
            ].map(([v, title]) => (
              <button key={v} aria-pressed={view === v} onClick={() => go(v)}>
                {v === "desk" ? <AudioLines /> : <LayoutDashboard />}
                {title}
              </button>
            ))}
          </nav>
          <div className="picker property">
            <button
              onClick={() => toggle("hotel")}
              aria-expanded={menu === "hotel"}
            >
              <span className={"thumb photo" + idx} />
              <span>
                {h.name}
                <small>{h.city}</small>
              </span>
              <ChevronDown />
            </button>
            {menu === "hotel" && (
              <div className="menu">
                {hotels.map((x, i) => (
                  <button
                    key={i}
                    onClick={() => {
                      if (idx !== i) {
                        reset();
                        setIndex(i);
                      }
                      setMenu("");
                    }}
                  >
                    <span className={"thumb photo" + i} />
                    <span>
                      {x.name}
                      <small>{x.city}</small>
                    </span>
                    {i === idx && <Check />}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      </header>
      <main className="bound">
        {view === "desk" ? (
          <>
            <div className="desk">
              <section
                className={"hero photo" + idx}
                aria-label="Voice receptionist"
              >
                <div className="topbar">
                  <span className="presence glass">
                    <i />
                    {active ? timer(elapsed) : "Available"}
                  </span>
                  <div className="picker">
                    <button
                      className="glass lang"
                      disabled={active}
                      onClick={() => toggle("lang")}
                    >
                      <Globe2 />
                      {hi ? "हिन्दी" : "English"}
                      <ChevronDown />
                    </button>
                    {menu === "lang" && (
                      <div className="menu">
                        {["English", "हिन्दी"].map((l, i) => (
                          <button
                            key={i}
                            onClick={() => {
                              language.current = i ? "hi" : "en";
                              setLang(language.current);
                              setMenu("");
                            }}
                          >
                            {l}
                            {hi === !!i && <Check />}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
                <div
                  className={
                    "aura " +
                    (active ? "live " : "") +
                    (topStatus === "Speaking" ? "talk" : "")
                  }
                >
                  <div className="orb">
                    <div className="mist" />
                    <Wave />
                  </div>
                </div>
                <div className="identity">
                  <h1>Aira</h1>
                  <p aria-live="polite">
                    {active || busy
                      ? topStatus +
                        (topStatus === "Thinking" || topStatus === "Connecting"
                          ? "…"
                          : "")
                      : trans("AI Receptionist", "एआई रिसेप्शनिस्ट")}
                  </p>
                </div>
                <div className="controls">
                  <IconButton
                    label={mute ? "Unmute microphone" : "Mute microphone"}
                    action={flipMic}
                  >
                    {mute ? <MicOff /> : <Mic />}
                  </IconButton>
                  <button
                    className={"dial " + (active ? "hang" : "")}
                    disabled={busy && !active}
                    onClick={active ? end : startCall}
                  >
                    {active ? <PhoneOff /> : <Phone />}
                    {active
                      ? trans("End call", "कॉल बंद करें")
                      : trans("Start call", "कॉल करें")}
                  </button>
                  <IconButton
                    label={silent ? "Enable speaker" : "Mute speaker"}
                    action={flipSound}
                  >
                    {silent ? <VolumeX /> : <Volume2 />}
                  </IconButton>
                </div>
              </section>
              {expanded && (
                <button
                  aria-label="Close expanded transcript"
                  className="backdrop"
                  onClick={() => setExpanded(false)}
                />
              )}
              <section
                className={"panel transcript " + (expanded ? "expanded" : "")}
              >
                <div className="transHeader">
                  <h2>
                    <MessageSquareText /> {trans("Live transcript", "बातचीत")}
                  </h2>
                  <div>
                    <IconButton
                      label="New conversation"
                      action={() =>
                        lines.length || active ? setModal("reset") : reset()
                      }
                    >
                      <RotateCcw />
                    </IconButton>
                    <IconButton
                      label={
                        expanded ? "Exit full screen" : "Expand transcript"
                      }
                      action={() => setExpanded(!expanded)}
                    >
                      {expanded ? <Shrink /> : <Expand />}
                    </IconButton>
                  </div>
                </div>
                <div className="stream" ref={stream} role="log">
                  {[
                    { text: greeting(h, hi), time: welcome } as Line,
                    ...lines,
                  ].map((line, i) => (
                    <div
                      key={i}
                      className={"line " + (line.guest ? "guest" : "")}
                    >
                      <span className="avatar">
                        {line.guest ? <UserRound /> : <AudioLines />}
                      </span>
                      <div className="bubble">
                        <b>{line.guest ? trans("You", "आप") : "Aira"}</b>
                        <time>{line.time ? clock(line.time) : ""}</time>
                        {!line.guest && !active && (
                          <button
                            className="play"
                            aria-label="Play or stop reply"
                            title="Play or stop reply"
                            onClick={() => playLine(line)}
                          >
                            <Volume2 />
                          </button>
                        )}
                        <p>{line.text}</p>
                        {line.data?.info && (
                          <small className="more">{line.data.info}</small>
                        )}
                        {line.data &&
                          ![
                            "Stay details",
                            "Conversation",
                            "Hotel information",
                          ].includes(line.data.tool) && (
                            <span className="event">
                              <CheckCheck />
                              {line.data.tool}
                            </span>
                          )}
                      </div>
                    </div>
                  ))}
                  {partial && <p className="subtle">{partial}…</p>}
                  {slowStart && connecting && (
                    <p className="subtle" role="status">
                      {trans(
                        "Connecting to reception. The first reply after a break can take about a minute.",
                        "रिसेप्शन से जुड़ रहे हैं। पहले जवाब में करीब एक मिनट लग सकता है।",
                      )}
                    </p>
                  )}
                  {busy && (
                    <div className="typing">
                      <i />
                      <i />
                      <i />
                    </div>
                  )}
                  {!busy && !error && last && (
                    <div className="choices">
                      {last.options?.map((r) => (
                        <button key={r.id} onClick={() => send(r.label)}>
                          {r.label} · {r.left} left · {money(r.total)}
                        </button>
                      ))}
                      {last.choices?.map((choice) => (
                        <button key={choice} onClick={() => send(choice)}>
                          {choice}
                        </button>
                      ))}
                      {["arrival", "departure", "edit"].includes(
                        last.ask || "",
                      ) && (
                        <input
                          aria-label="Select a date"
                          type="date"
                          min={today()}
                          value={date}
                          onChange={(e) => {
                            setDate(e.target.value);
                            if (e.target.value) send(e.target.value);
                          }}
                        />
                      )}
                      {last.id && (
                        <button onClick={() => go("dashboard")}>
                          View dashboard
                        </button>
                      )}
                    </div>
                  )}
                  {error && (
                    <div className="error" role="alert">
                      {error}{" "}
                      {retry && (
                        <button onClick={() => send(retry.text, retry.key)}>
                          Retry
                        </button>
                      )}{" "}
                      <button onClick={() => reset()}>New chat</button>
                    </div>
                  )}
                </div>
                {!lines.length && !busy && (
                  <div className="quick">
                    <p>{trans("Try asking", "पूछें")}</p>
                    <div>
                      {quick.map((q) => (
                        <button key={q.title} onClick={() => send(q.q)}>
                          {q.icon}
                          {q.title}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
                <form
                  className="compose"
                  onSubmit={(e) => {
                    e.preventDefault();
                    send(draft);
                  }}
                >
                  <input
                    aria-label="Message Aira"
                    maxLength={400}
                    value={draft}
                    onChange={(e) => setDraft(e.target.value)}
                    placeholder={trans("Type a message…", "संदेश लिखें…")}
                  />
                  <button
                    aria-label="Send message"
                    disabled={!draft.trim() || busy}
                  >
                    {busy ? (
                      <LoaderCircle className="spin" />
                    ) : (
                      <SendHorizontal />
                    )}
                  </button>
                </form>
              </section>
            </div>
            <div className="roomHead">
              <h2>Rooms &amp; rates</h2>
              <button onClick={() => setModal("policies")}>
                <Info />
                Property details
              </button>
            </div>
            <section className="rooms">
              {h.rooms.map((r, i) => (
                <button
                  className="panel room"
                  key={r.id}
                  onClick={() => setModal(r.id)}
                >
                  <span className={"roomPic pic" + i} />
                  <span className="roomText">
                    <strong>{r.label}</strong>
                    <small>
                      <UsersRound />
                      Up to {r.capacity} guests
                    </small>
                    <span>
                      <b>{money(r.price)}</b> / night
                    </span>
                  </span>
                </button>
              ))}
            </section>
          </>
        ) : (
          <Dashboard
            key={h.id}
            hotel={h}
            onOpen={() => go("desk")}
            active={active}
            end={end}
          />
        )}
        <footer>
          <button className="tour" onClick={() => setModal("tour")}>
            <CirclePlay />
            Watch 2-minute tour
          </button>{" "}
          <span>
            Simulated reservations only. Use fictional guest details.
          </span>{" "}
          <button onClick={() => setModal("privacy")}>How it works</button>
        </footer>
      </main>
      {modal && (
        <div className="backdrop above" onClick={() => setModal("")}>
          <section
            className={"panel modal " + (modal === "tour" ? "theater" : "")}
            role="dialog"
            aria-modal="true"
            onClick={(e) => e.stopPropagation()}
          >
            <IconButton label="Close" action={() => setModal("")}>
              <X />
            </IconButton>
            {modal === "tour" ? (
              <>
                <h2>StayDesk walkthrough</h2>
                <p>A simulated booking in text mode</p>
                <video
                  autoPlay
                  controls
                  playsInline
                  src="/staydesk-tour.mp4"
                  aria-label="Two-minute text session walkthrough"
                />
              </>
            ) : selection ? (
              <>
                <div className={"roomPic pic" + h.rooms.indexOf(selection)} />
                <h2>{selection.label}</h2>
                <p>{selection.detail}</p>
                <p>
                  Up to {selection.capacity} guests · Includes breakfast and
                  Wi-Fi
                </p>
                <h3>{money(selection.price)} per night</h3>
                <button
                  className="primary"
                  onClick={() =>
                    send(
                      trans(
                        "Check availability for a " + selection.label,
                        selection.label + " चाहिए",
                      ),
                    )
                  }
                >
                  Check availability
                </button>
              </>
            ) : modal === "policies" ? (
              <>
                <h2>{h.name}</h2>
                <p>{h.location} · Fictional property</p>
                {policies(h).map(([k, v]) => (
                  <div className="row" key={k}>
                    <span>{k}</span>
                    <b>{v}</b>
                  </div>
                ))}
              </>
            ) : modal === "reset" ? (
              <>
                <h2>Start a new conversation?</h2>
                <p>
                  This ends the current session. Saved bookings, requests and
                  history will remain in your dashboard.
                </p>
                <button className="primary" onClick={reset}>
                  New conversation
                </button>
              </>
            ) : (
              <>
                <h2>About this demo</h2>
                <p>
                  Try a room enquiry by voice or text. Use a fictional name and
                  four made-up phone digits, like 4826. Keep the digits and
                  booking ID together to look up, change or cancel a stay.
                </p>
                <p>
                  Open in Chrome with a microphone for browser speech. Your
                  browser may send audio to its speech service. Use headphones
                  for easier interruptions. Speech support varies by language
                  and device.
                </p>
                <p>
                  This demo stores conversations and bookings on the server
                  under a random browser ID. Only this browser profile can see
                  your dashboard. Don’t enter personal or payment information.
                  Staff requests are simulated and cannot reach emergency
                  services.
                </p>
              </>
            )}
          </section>
        </div>
      )}
    </div>
  );
}

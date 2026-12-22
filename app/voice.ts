import type { Reply } from "../agent/session";
export function spoken(text: string) {
  return text
    .replace(/₹([\d,]+)/g, (_, n) => n.replaceAll(",", "") + " rupees")
    .replace(
      /\b(AZR|PNE)-(\d+)/g,
      (_, a, n) => a.split("").join(" ") + ", " + n.split("").join(" "),
    )
    .replace(/(ending |अंक )(\d{4})/g, (_, p, s) => p + s.split("").join(" "))
    .replaceAll("·", ",");
}
export type VoiceHooks = {
  status: (s: string) => void;
  interim: (s: string) => void;
  say: (s: string, end: number, barge?: number) => void;
  error: (s: string) => void;
  metric: (key: string, ms: number) => void;
  remote: (q: string, r: Reply) => void;
};
export class Voice {
  hooks: VoiceHooks;
  recog: any;
  muted = false;
  silent = false;
  active = true;
  started = false;
  talking = false;
  generation = 0;
  lang = "en";
  lastEnd = 0;
  interrupted?: number;
  room?: import("livekit-client").Room;
  audios: HTMLMediaElement[] = [];
  constructor(hooks: VoiceHooks) {
    this.hooks = hooks;
  }
  status(s: string) {
    if (this.active)
      this.hooks.status(this.muted && s === "Listening" ? "Muted" : s);
  }
  interrupt() {
    if (!this.talking) return;
    this.generation++;
    this.talking = false;
    window.speechSynthesis?.cancel();
    this.status("Listening");
  }
  start(lang: string, welcome: string) {
    this.lang = lang;
    const engine =
      (window as any).SpeechRecognition ||
      (window as any).webkitSpeechRecognition;
    if (!engine)
      throw Error(
        "Voice input is unavailable here. Open in Chrome or type below.",
      );
    const r = (this.recog = new engine());
    r.continuous = true;
    r.interimResults = true;
    r.lang = lang === "hi" ? "hi-IN" : "en-IN";
    r.onstart = () => {
      this.started = true;
      if (!this.active || this.muted) {
        r.abort();
        return;
      }
      if (welcome) {
        this.speak(welcome, lang === "hi");
        welcome = "";
      } else if (!this.talking) this.status("Listening");
    };
    r.onspeechstart = () => {
      if (!this.active || this.muted) return;
      this.lastEnd = 0;
      if (this.talking) {
        this.interrupted = performance.now();
        this.interrupt();
      }
    };
    r.onspeechend = () => {
      this.lastEnd = performance.now();
    };
    r.onresult = (e: any) => {
      if (!this.active || this.muted) return;
      let interim = "",
        final = "";
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const result = e.results[i];
        if (result.isFinal) final += result[0].transcript + " ";
        else interim += result[0].transcript;
      }
      if (this.talking && (interim || final)) {
        this.interrupted = performance.now();
        this.interrupt();
      }
      this.hooks.interim(interim);
      if (final.trim()) {
        const at = performance.now(),
          delay = this.interrupted
            ? Math.round(at - this.interrupted)
            : undefined;
        this.hooks.say(
          final.trim(),
          this.lastEnd && at - this.lastEnd < 5000 ? this.lastEnd : 0,
          delay,
        );
        this.lastEnd = 0;
        this.interrupted = undefined;
      }
    };
    r.onerror = (e: any) => {
      if (!this.active || ["no-speech", "aborted"].includes(e.error)) return;
      this.hooks.error(
        e.error === "not-allowed"
          ? "Microphone access is off. Allow it in browser settings, or type below."
          : e.error === "audio-capture"
            ? "No microphone detected. You can still type below."
            : "Speech recognition stopped. Try Chrome with a network connection, or type below.",
      );
    };
    r.onend = () => {
      this.started = false;
      setTimeout(() => {
        if (this.active && !this.muted && !this.started)
          try {
            r.start();
          } catch {}
      }, 300);
    };
    if (!this.muted) r.start();
    else this.status("Muted");
  }
  async connect(url: string, token: string) {
    const { Room, RoomEvent, Track } = await import("livekit-client");
    if (!this.active) return;
    const room = (this.room = new Room());
    room
      .on(RoomEvent.TrackSubscribed, (track) => {
        if (track.kind === Track.Kind.Audio) {
          const el = track.attach();
          el.muted = this.silent;
          this.audios.push(el);
          document.body.appendChild(el);
        }
      })
      .on(RoomEvent.DataReceived, (data, peer, _, topic) => {
        if (!this.active || topic !== "aira" || !peer?.isAgent) return;
        const event = JSON.parse(new TextDecoder().decode(data));
        if (event.state) this.status(event.state);
        if (event.partial != null) this.hooks.interim(event.partial);
        if (event.reply) this.hooks.remote(event.guest, event.reply);
      })
      .on(RoomEvent.Disconnected, () => {
        if (this.active)
          this.hooks.error(
            "The voice connection ended. Your chat is still available.",
          );
      });
    await room.connect(url, token);
    if (!this.active) {
      await room.disconnect();
      return;
    }
    await room.startAudio();
    await room.localParticipant.setMicrophoneEnabled(!this.muted);
    this.status("Listening");
  }
  toggle(muted: boolean, silent: boolean) {
    const changed = muted !== this.muted;
    this.muted = muted;
    this.silent = silent;
    if (this.room) {
      if (changed)
        this.room.localParticipant
          .setMicrophoneEnabled(!muted)
          .catch(() => this.hooks.error("Microphone unavailable."));
      this.audios.forEach((a) => (a.muted = silent));
    }
    if (silent) this.interrupt();
    if (!changed) return;
    if (muted) {
      this.recog?.abort();
      this.hooks.interim("");
      this.status("Muted");
    } else {
      if (!this.started)
        try {
          this.recog?.start();
        } catch {}
      this.status("Listening");
    }
  }
  speak(text: string, hi: boolean, key?: string, end?: number) {
    if (!this.active || this.room) return;
    this.interrupt();
    if (this.silent || !window.speechSynthesis) {
      this.status("Listening");
      return;
    }
    const synth = window.speechSynthesis,
      utter = new SpeechSynthesisUtterance(spoken(text)),
      gen = ++this.generation;
    utter.lang = hi ? "hi-IN" : "en-IN";
    const list = synth
      .getVoices()
      .filter((v) => v.lang.startsWith(hi ? "hi" : "en"));
    const chosen =
      list.find((v) =>
        /Neerja|Veena|Aditi|Google UK English Female|Samantha|Kajal|Swara|Lekha/i.test(
          v.name,
        ),
      ) ||
      list.find((v) => v.lang === utter.lang) ||
      list[0];
    if (chosen) utter.voice = chosen;
    utter.rate = 1.03;
    utter.onstart = () => {
      if (gen !== this.generation) return;
      this.status("Speaking");
      if (end && key)
        this.hooks.metric(key, Math.round(performance.now() - end));
    };
    utter.onerror = utter.onend = () => {
      if (gen !== this.generation) return;
      this.talking = false;
      this.status("Listening");
    };
    this.talking = true;
    synth.speak(utter);
  }
  close() {
    this.active = false;
    this.interrupt();
    this.recog?.abort();
    this.room?.disconnect();
    this.audios.forEach((x) => x.remove());
  }
}

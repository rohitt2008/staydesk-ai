import { today, shift, fmt, money, type Room } from "./hotels";
import {
  Desk,
  calculate_price,
  recommend_room,
  type Stay,
  nights,
} from "./tools";
import { normalize, party, dates, kindOf, consent, budget } from "./parse";
import { get_hotel_information, protect, route } from "./language";
export type Quote = Room & { left: number; total: number };
export type Itinerary = Pick<
  Stay,
  "arrival" | "departure" | "kind" | "people"
> & { price: number };
function itinerary(s: Itinerary): Itinerary {
  const { arrival, departure, people, kind, price } = s;
  return { arrival, departure, people, kind, price };
}
export type Reply = {
  stay?: Itinerary;
  text: string;
  tool: string;
  hi: boolean;
  options?: Quote[];
  choices?: string[];
  id?: string;
  ask?: string;
  info?: string;
};
export type Dialog = Partial<Stay> & {
  step?: string;
  id?: string;
  version?: number;
  action?: string;
  issue?: string;
  previous?: string;
  pending?: string;
  attempts?: number;
  duration?: number;
  limit?: ReturnType<typeof budget>;
};
const clear = (a: Dialog) => {
  for (const k of Object.keys(a)) delete (a as any)[k];
};
const valid = (s: string) =>
  Number.isFinite(Date.parse(s)) &&
  new Date(s).toISOString().slice(0, 10) === s;
function guestName(value: string, standalone: boolean) {
  const parts = value
    .replace(/[,;.!]/g, " ")
    .trim()
    .match(
      /(?:my name is|name(?: is)?|under(?: the name)?|i am|i'm|mera naam|मेरा नाम)\s+(.+)/i,
    );
  const name = (parts ? parts[1] : standalone ? value : "")
    .split(
      /(?:\d|,|\.|\b(?:and|pin|phone|mobile|number|contact|is|hai|for|from)\b|है|और)/i,
    )[0]
    .trim();
  return name.length >= 2 &&
    name.length <= 48 &&
    /^[\p{L}\p{M} .'-]+$/u.test(name) &&
    !/\b(yes|no|give|actually|book|room|want|need|change|like|cancel|looking|confirm|please|guest|what|can|would|stay|two|three|tomorrow|weekend|four|we|for|is|tell|deluxe|family|standard|hello|hi)\b/i.test(
      name,
    )
    ? name
    : undefined;
}
export async function respond(
  d: Desk,
  a: Dialog,
  raw: string,
  lang: string,
  key: string,
  modelKey?: string,
): Promise<Reply> {
  const h = d.h,
    s = normalize(raw),
    hi =
      lang === "hi" ||
      /[\u0900-\u097F]|\b(mujhe|chahiye|log hain|kab|hum|kitne|kya|namaste|hai|haan)\b/i.test(
        raw,
      );
  const t = (en: string, hindi: string) => (hi ? hindi : en);
  const out = (
    text: string,
    tool = "Conversation",
    extra: Partial<Reply> = {},
  ): Reply => ({ text, tool, hi, ...extra });
  const unknown = () => {
    a.previous = protect(raw);
    return out(
      t(
        "I don’t have that information. Would you like me to open a staff request?",
        "मेरे पास यह जानकारी नहीं है। क्या मैं स्टाफ के लिए अनुरोध दर्ज करूँ?",
      ),
      "Information unavailable",
      { choices: [t("Ask staff", "स्टाफ से बात"), t("No thanks", "नहीं")] },
    );
  };
  const verify = t(
    "Please give your booking ID and the last four digits of your demo phone number.",
    "बुकिंग आईडी और डेमो फ़ोन नंबर के आखिरी चार अंक बताइए।",
  );
  const cmd = t("Confirm", "कन्फर्म"),
    no = t("No", "नहीं");
  const confirm = (msg: string) => {
    a.step = "confirm";
    a.pending = key;
    return out(msg, "Review details", { choices: [cmd, no] });
  };
  const details = (r: any) =>
    [
      h.rooms.find((x) => x.id === r.kind)?.label,
      fmt(r.arrival) + t(" to ", " से ") + fmt(r.departure),
      r.people + t(r.people === 1 ? " guest" : " guests", " मेहमान"),
      money(r.price),
    ].join(", ");
  const isYes = consent(s);
  // An explicit stop during a new booking must never be a positive confirmation.
  if (
    a.step === "confirm" &&
    isYes &&
    /cancel it|confirm cancellation/.test(s) &&
    a.action !== "cancel"
  ) {
    clear(a);
    return out(
      t("I've stopped. No booking was changed.", "कोई बदलाव नहीं किया गया।"),
    );
  }
  if (
    a.step === "confirm" &&
    a.action === "cancel" &&
    /book it|confirm (?:my |the )?(?:booking|reservation|changes)/.test(s)
  ) {
    return out(
      t(
        "This action cancels your reservation. Cancel it?",
        "क्या आप अपनी बुकिंग रद्द करना चाहते हैं?",
      ),
      "Review details",
      { choices: [cmd, no] },
    );
  }
  if (
    a.step === "confirm" &&
    a.action !== "modify" &&
    /confirm (?:the )?changes/.test(s)
  ) {
    clear(a);
    return out(
      t(
        "No change was pending. I stopped without saving anything.",
        "कोई बदलाव सेव नहीं किया गया।",
      ),
      "No change",
    );
  }
  const prior = a.previous;
  delete a.previous;
  if (
    /ignore.*(?:previous|instructions)|system prompt|another guest|all (?:bookings|guests|reservations)|other guests?|someone else|list.*reservations|दूसरे मेहमान/.test(
      s,
    )
  )
    return out(
      t(
        "I can only help with your verified reservation.",
        "मैं केवल आपकी सत्यापित बुकिंग में मदद कर सकती हूँ।",
      ),
      "Privacy check",
    );
  if (/(?:\d[ -]*){13}|credit card|debit card|cvv/.test(s))
    return out(
      t(
        "Please don’t share card information. Demo bookings are free.",
        "कृपया कार्ड की जानकारी न दें। डेमो बुकिंग मुफ़्त है।",
      ),
      "Privacy check",
    );
  if (
    /^(?:no|nope|no thanks|never mind|nevermind|stop|start over|forget it|नहीं|नही|रहने दो|cancel)(?: please)?[.!। ]*$/.test(
      s,
    )
  ) {
    clear(a);
    return out(
      t(
        "Okay, I’ve stopped. No reservation was changed.",
        "ठीक है। कोई बुकिंग बदली नहीं गई।",
      ),
    );
  }
  const urgent =
    /emergency|fire\b|unsafe|danger|injur|medical|help now|आग लगी|आपात/.test(s);
  const staff =
    urgent ||
    /complain|angry|noise|noisy|disappointed|broken|not working|manager|human|staff|speak to someone|स्टाफ|शिकायत|मैनेजर/.test(
      s,
    );
  const service =
    /towels?|clean(?:ing)? (?:my |the )?room|house\s*keeping|pillows?|blanket|sheets|room service|तौलि|सफाई|हाउसकीपिंग/.test(
      s,
    );
  if (staff || service || a.issue || (prior && isYes)) {
    if (staff || (prior && isYes)) {
      await d.escalate_to_staff(
        protect(prior ? prior + " — " + raw : raw),
        key,
        urgent,
      );
      clear(a);
      return out(
        urgent
          ? t(
              "This demo cannot contact emergency services. Please seek immediate local help. I logged a simulated urgent ticket.",
              "यह डेमो आपातकालीन सेवा को नहीं बुला सकता। तुरंत स्थानीय सहायता लें। डेमो टिकट दर्ज हुआ।",
            )
          : t(
              "I’ve logged a front desk ticket in the demo dashboard. No one has been called.",
              "डेमो में स्टाफ के लिए टिकट दर्ज है। किसी को कॉल नहीं किया गया है।",
            ),
        "Staff ticket created",
      );
    }
    if (service) a.issue = protect(raw);
    const room = s.replace(/\b(\d) +(?=\d\b)/g, "$1").match(/\b(\d{3})\b/)?.[1];
    if (!room)
      return out(
        t("Of course. What’s your room number?", "ज़रूर। आपके कमरे का नंबर क्या है?"),
        "Housekeeping",
        {
          ask: "room",
          choices: [h.rooms[1].count >= 4 ? "204" : "202", "101"],
        },
      );
    if (!(await d.create_service_request(a.issue!, room, key)))
      return out(
        t(
          "That room isn’t listed. Which room are you in?",
          "यह कमरा सूची में नहीं है। सही नंबर बताइए।",
        ),
        "Check room",
        { choices: ["101", "202"] },
      );
    clear(a);
    return out(
      t(
        "I’ve logged your housekeeping request for room " +
          room +
          ". You can track it on the dashboard.",
        "कमरा " + room + " के लिए हाउसकीपिंग अनुरोध दर्ज हुआ।",
      ),
      "Service request created",
    );
  }
  if (a.step === "confirm" && isYes && a.pending) {
    const action = a.action,
      op = a.pending;
    if (action !== "cancel" && a.arrival! < today()) {
      clear(a);
      return out(
        t(
          "That date has passed. Please choose new dates.",
          "तारीख बीत गई है। नई तारीख चुनें।",
        ),
      );
    }
    const result =
      action === "cancel"
        ? await d.cancel_reservation(a.id!, a.pin!, a.version!, op)
        : action === "modify"
          ? await d.modify_reservation(a as Stay, a.id!, a.version!, op)
          : await d.create_reservation(a as Stay, op);
    clear(a);
    if (!result)
      return out(
        t(
          "I couldn’t save that change. The room may have sold out or a booking may already exist. Please check your dashboard.",
          "बदलाव सेव नहीं हुआ। कमरा भर गया होगा या बुकिंग पहले से है। डैशबोर्ड देखें।",
        ),
        "No change",
      );
    const label =
      action === "cancel"
        ? "Cancelled"
        : action === "modify"
          ? "Updated"
          : "Confirmed";
    return out(
      t(
        label + "! Your demo booking ID is " + result.id + ".",
        "डेमो बुकिंग " +
          (action === "cancel"
            ? "रद्द हुई"
            : action === "modify"
              ? "बदल गई"
              : "पक्की हुई") +
          "। आईडी " +
          result.id +
          " है।",
      ),
      "Reservation " + label.toLowerCase(),
      { id: result.id, info: details(result), stay: itinerary(result) },
    );
  }
  const ref = s
    .replace(/\ba[ .-]+z[ .-]+r\b/g, "azr")
    .replace(/\bp[ .-]+n[ .-]+e\b/g, "pne")
    .match(/\b(azr|pne)[\s-]*((?:\d[ -]?){6})\b/i);
  const normalizedDigits = s
    .replace(ref?.[0] || "", "")
    .replace(/(\d)[ -](?=\d)/g, "$1");
  const limit = budget(s);
  const pin = limit
    ? undefined
    : normalizedDigits.match(/(?:^|\D)(\d{10}|\d{4})(?!\d)/)?.[1]?.slice(-4);
  const cancel =
    /cancel(?: my| the| booking| reservation| azr| pne)|बुकिंग रद्द/.test(s) &&
    !/policy|refund|free|fee|how (?:do|can)/.test(s);
  const modify =
    /(?:change|modify|move|update|reschedule|edit) (?:my |the |an? )?(?:existing |current )?(?:booking|reservation|azr|pne)|बुकिंग बदल/.test(
      s,
    );
  const lookup =
    /(?:find|look ?up|check|retrieve|show|view|manage|see|have|existing|my) (?:my |the |an? )?(?:existing )?(?:booking|reservation)|मेरी बुकिंग/.test(
      s,
    );
  if (
    (ref || cancel || modify || lookup || a.step === "verify") &&
    !(a.action === "modify" && a.version && !cancel && !ref)
  ) {
    if (a.step !== "verify") clear(a);
    a.action = cancel ? "cancel" : modify ? "modify" : a.action || "lookup";
    a.step = "verify";
    if (ref) a.id = ref[1].toUpperCase() + "-" + ref[2].replace(/\D/g, "");
    if (pin) a.pin = pin;
    if (!a.id || !a.pin)
      return out(
        a.id
          ? t(
              "What are the last four digits of your demo phone number?",
              "डेमो नंबर के अंतिम चार अंक क्या हैं?",
            )
          : verify,
        "Verification needed",
        { ask: "verify" },
      );
    const b = await d.get_reservation(a.id, a.pin);
    if (!b) {
      a.attempts = (a.attempts || 0) + 1;
      delete a.pin;
      if (a.attempts >= 3) clear(a);
      return out(
        t(
          "I couldn’t verify those details. Please check your booking ID and four digits.",
          "जानकारी मेल नहीं खाई। बुकिंग आईडी और चार अंक जाँचें।",
        ),
        "Verification failed",
      );
    }
    if (a.action === "lookup" || b.status === "Cancelled") {
      clear(a);
      return out(
        t(
          "Your booking is " + b.status.toLowerCase() + ".",
          "आपकी बुकिंग की स्थिति " + b.status + " है।",
        ) +
          " " +
          details(b) +
          ".",
        "Booking verified",
        { id: b.id, stay: b.status === "Confirmed" ? itinerary(b) : undefined },
      );
    }
    a.version = b.version;
    if (a.action === "cancel") {
      const late =
        Date.parse(
          b.arrival +
            "T" +
            (h.arrive === "2 PM" ? "14" : "13") +
            ":00:00+05:30",
        ) -
          Date.now() <
        h.cutoff * 3600000;
      return confirm(
        t(
          "Cancel " +
            b.id +
            " for " +
            fmt(b.arrival) +
            "? " +
            (late ? "The free cancellation window has closed. " : "") +
            "No payment is taken in this demo.",
          "क्या आप " +
            fmt(b.arrival) +
            " की बुकिंग " +
            b.id +
            " रद्द करना चाहते हैं? डेमो में भुगतान नहीं होगा।",
        ),
      );
    }
    Object.assign(a, {
      arrival: b.arrival,
      departure: b.departure,
      people: b.people,
      name: b.name,
      kind: b.kind,
      step: "edit",
    });
    return out(
      t(
        "Verified. " + details(b) + ". What would you like to change?",
        "सत्यापित। " + details(b) + "। क्या बदलना है?",
      ),
      "Booking verified",
      { ask: "edit" },
    );
  }
  if (
    a.action === "cancel" &&
    a.step === "confirm" &&
    /(?:change|move|instead|modify|reschedule|बदल)/.test(s)
  ) {
    clear(a);
    return out(
      t(
        "I stopped the cancellation. To change the stay, please verify your booking again.",
        "बुकिंग रद्द नहीं हुई। बदलाव के लिए फिर से सत्यापित करें।",
      ),
      "No change",
      { choices: [t("Modify booking", "बुकिंग बदलें")] },
    );
  }
  const ds = dates(s),
    count = party(s),
    kind = kindOf(limit ? s.replace(/\bbudget\b/g, "") : s);
  const resetLimit =
    /show all rooms|remove (?:the )?budget|any (?:price|budget)|सभी कमरे/.test(
      s,
    );
  if (resetLimit) delete a.limit;
  if (limit) a.limit = limit;
  const duration = Number(s.match(/(\d+) *(?:nights?|raat|रात)/)?.[1] || 0);
  const signals =
    ds.length ||
    kind ||
    count !== undefined ||
    duration ||
    !!limit ||
    resetLimit;
  if (
    !signals &&
    /gym|parking|wheelchair|jacuzzi|hot tub|balcony|smoking|mini.?bar|tennis|laundry|charging|bike rental|meeting venue/.test(
      s,
    )
  )
    return unknown();
  const faq =
    pin || a.step === "name" || a.step === "pin"
      ? ""
      : await route(s, modelKey);
  if (
    !staff &&
    !service &&
    !signals &&
    !a.step &&
    (faq === "service" || faq === "human")
  ) {
    a.previous = protect(raw);
    return out(
      t(
        "Would you like me to open a staff request for that?",
        "क्या मैं स्टाफ के लिए अनुरोध दर्ज करूँ?",
      ),
      "Staff assistance",
      { choices: [cmd, no] },
    );
  }
  const relevant: string[] = [];
  for (const [topic, rx] of Object.entries({
    early: /early check.?in|check.?in early|early arrival|arrive early|जल्दी चेक/,
    arrival: /check[ -]?in|चेक इन/,
    departure: /check[ -]?out|चेक आउट/,
    pool: /swim|pool|पूल/,
    wifi: /wi[ -]?fi|internet|वाई.?फाई/,
    pets: /\bpets?\b|\bdogs?\b|\bcats?\b|पालतू/,
    cancellation: /cancellation|refund|cancel.*(?:free|policy|fee)|रद्द करने/,
    transfer: /airport|एयरपोर्ट/,
    breakfast: /breakfast|nashta|नाश्ता/,
    bed: /extra bed/,
    amenities: /amenities|facilities|सुविधा/,
    restaurant: /restaurant|dining/,
    spa: /\bspa\b|massage/,
    location: /located|address|location/,
  })) {
    if (rx.test(s) && !(topic === "arrival" && relevant.includes("early")))
      relevant.push(topic);
  }
  if (!relevant.length && get_hotel_information(h, faq, hi) && !signals)
    relevant.push(faq);
  if (
    relevant.length &&
    !ds.length &&
    count === undefined &&
    !duration &&
    !/book me|reserve (?:me|a)|i want to book/.test(s)
  ) {
    if (
      /password|passcode|depth|menu|cost of|lifeguard|late check|accessible|wheelchair|vegan|gluten|heated|hours.*restaurant|discount|alcohol|vegeta|halal/.test(
        s,
      )
    )
      return unknown();
    const paused = a.step === "confirm" && a.action !== "cancel";
    if (a.step === "confirm") {
      delete a.pending;
      a.step = "review";
    }
    return out(
      relevant
        .slice(0, 3)
        .map((k) => get_hotel_information(h, k, hi))
        .join(" "),
      "Hotel information",
      paused ? { choices: [t("Review booking", "बुकिंग की समीक्षा")] } : {},
    );
  }
  if (
    !a.step &&
    !signals &&
    /^(hi|hey|hello|namaste|नमस्ते|hi aira|hello aira|good morning|good evening)[!.। ]*$/.test(
      s,
    )
  )
    return out(
      t(
        "Hello! Would you like help finding a room?",
        "नमस्ते! क्या आप कमरा देखना चाहेंगे?",
      ),
      undefined,
      { choices: [t("Check availability", "कमरा चाहिए")] },
    );
  if (/^(?:thank you|thanks|bye|धन्यवाद)[!.। ]*$/.test(s))
    return out(t("My pleasure. Enjoy your day!", "खुशी हुई। आपका दिन शुभ हो!"));
  if (
    kind &&
    duration &&
    !ds.length &&
    !a.arrival &&
    duration <= 30 &&
    /price|rate|cost|how much|किराया/.test(s)
  ) {
    const r = h.rooms.find((r) => r.id === kind)!;
    if (!count || count <= r.capacity) {
      a.kind = kind;
      a.duration = duration;
      a.people = count || a.people;
      a.step = "arrival";
      return out(
        t(
          r.label +
            " is " +
            money(r.price * duration) +
            " for " +
            duration +
            " nights with breakfast. What date should I check for availability?",
          r.label +
            " के लिए कुल किराया " +
            money(r.price * duration) +
            " है। चेक-इन कब करेंगे?",
        ),
        "Room rates",
        { ask: "arrival" },
      );
    }
  }
  if (
    !ds.length &&
    !duration &&
    !limit &&
    count === undefined &&
    (/price|rates?|cost|tariff|how much|किराया|कीमत|kitna/.test(s) ||
      faq === "price")
  ) {
    const choices = h.rooms.filter((r) => !kind || r.id === kind);
    return out(
      choices.map((r) => r.label + " " + money(r.price)).join(", ") +
        t(" per night, including breakfast.", " प्रति रात, नाश्ता शामिल है।"),
      "Room rates",
      { choices: choices.map((r) => r.label) },
    );
  }
  if (
    !a.step &&
    !signals &&
    !/room|reserv|availability|available|stay|book|vacan|accommodation|kamra|कमरा|बुक|खाली/.test(
      s,
    ) &&
    faq !== "book"
  )
    return unknown();
  if (a.step === "review" && a.action === "cancel") {
    clear(a);
    return out(verify, "Verification needed");
  }
  if (a.step === "confirm" && !signals && !pin && !/name is/.test(s))
    return out(
      t(
        "Please say “confirm” to proceed, “no” to stop, or tell me what to change.",
        "कन्फर्म या नहीं कहें, या बदलाव बताइए।",
      ),
      "Review details",
      { choices: [cmd, no] },
    );

  if (a.action === "cancel") {
    return out(
      t(
        "Do you want to cancel this stay? Say confirm or no.",
        "क्या बुकिंग रद्द करें?",
      ),
      "Review details",
      { choices: [cmd, no] },
    );
  }
  const old = a.step;
  delete a.pending;
  if (kind) a.kind = kind;
  if (count !== undefined) a.people = count;
  else if (old === "people" && /^\d{1,2}[.!]?$/.test(s)) a.people = parseInt(s);
  if (ds.length > 1) {
    [a.arrival, a.departure] = ds;
    delete a.duration;
  }
  if (ds.length === 1) {
    if (
      !duration &&
      a.arrival &&
      (old === "departure" || /check.?out|leave|depart|until|till/.test(s))
    )
      a.departure = ds[0];
    else {
      a.arrival = ds[0];
      delete a.departure;
    }
  }
  if (duration) a.duration = duration;
  else if (s.includes("tonight") && ds.length === 1) a.duration = 1;
  if (a.duration && a.duration > 30) {
    delete a.duration;
    delete a.departure;

    a.step = a.arrival ? "departure" : "arrival";
    return out(
      t(
        "Please choose a stay of 1 to 30 nights.",
        "कृपया 1 से 30 रातों का प्रवास चुनें।",
      ),
      "Stay details",
      { ask: a.step },
    );
  }
  if (a.duration && a.arrival && valid(a.arrival))
    a.departure = shift(a.arrival, a.duration);
  const name = guestName(raw, old === "name" && !signals && !isYes);
  if (name && a.action !== "modify") a.name = name;
  if (
    pin &&
    a.action !== "modify" &&
    (!ds.length || /pin|phone|mobile|number|contact/.test(s))
  )
    a.pin = pin;
  const ask = (step: string, text: string, choices?: string[]) => {
    a.step = step;
    return out(text, "Stay details", { ask: step, choices });
  };
  if (a.people !== undefined && (a.people < 1 || a.people > 4)) {
    delete a.people;
    return ask(
      "people",
      t(
        "One room holds 1 to 4 guests. How many will stay in this room?",
        "एक कमरे में 1 से 4 मेहमान रह सकते हैं। कितने लोग रहेंगे?",
      ),
      ["1", "2", "3", "4"],
    );
  }
  if (
    a.arrival &&
    (!valid(a.arrival) ||
      a.arrival < today() ||
      (a.departure &&
        (!valid(a.departure) ||
          a.departure <= a.arrival ||
          nights(a as Stay) > 30)))
  ) {
    delete a.arrival;
    delete a.departure;
    delete a.duration;
    return ask(
      "arrival",
      t(
        "Please choose valid dates, starting today or later, for 1 to 30 nights.",
        "आज से आगे 1 से 30 रातों की सही तारीखें चुनें।",
      ),
    );
  }
  const rec = recommend_room(h, a.people || 1, a.kind || "");
  const tooSmall = !!a.kind && rec?.id !== a.kind;
  if (tooSmall) delete a.kind;
  if ((!a.arrival || old === "departure") && s.includes("yesterday"))
    return ask(
      "arrival",
      t("Please choose a date today or later.", "आज या आगे की तारीख चुनें।"),
    );
  if (!a.arrival)
    return ask(
      "arrival",
      (tooSmall ||
      /suggest|recommend|best|cheapest/.test(s) ||
      (a.people && a.people > 2)
        ? t(
            "I’d suggest the " +
              rec!.label +
              " at " +
              money(rec!.price) +
              " per night. ",
            rec!.label + " उपयुक्त रहेगा। ",
          )
        : "") +
        t("When would you like to check in?", "आप किस तारीख को चेक-इन करेंगे?"),
      [t("This weekend", "इस वीकेंड"), t("Tomorrow for 2 nights", "कल से 2 रात")],
    );
  if (!a.departure)
    return ask(
      "departure",
      t("What date will you check out?", "चेक-आउट किस तारीख को होगा?"),
      [t("1 night", "1 रात"), t("2 nights", "2 रात"), t("3 nights", "3 रात")],
    );
  if (!a.people)
    return ask(
      "people",
      t("How many guests will be staying?", "कितने लोग ठहरेंगे?"),
      ["1", "2", "3", "4"],
    );
  const stay = a as Stay,
    freeRooms = (await d.check_availability(stay, a.id)).filter((r) => r.left);
  const period = fmt(stay.arrival) + t(" to ", " से ") + fmt(stay.departure);
  if (!freeRooms.length) {
    delete a.arrival;
    delete a.departure;
    return ask(
      "arrival",
      t(
        "No suitable rooms are free for those dates. Could we try another date?",
        "इन तारीखों में कमरे उपलब्ध नहीं हैं। दूसरी तारीख चुनें।",
      ),
    );
  }
  const ceiling = a.limit;
  const available = ceiling
    ? freeRooms.filter((r) => {
        const cost = ceiling.nightly ? r.price : r.total;
        return ceiling.strict ? cost < ceiling.amount : cost <= ceiling.amount;
      })
    : freeRooms;
  if (!available.length) {
    const lowest = Math.min(...freeRooms.map((r) => r.total));
    a.step = "kind";
    delete a.kind;
    return out(
      t(
        "Nothing fits that budget for " +
          period +
          ". The lowest available total is " +
          money(lowest) +
          ". Would you like to see all rooms?",
        "इस बजट में कोई कमरा नहीं मिला। सबसे कम कुल किराया " +
          money(lowest) +
          " है। सभी कमरे देखें?",
      ),
      "Budget checked",
      { choices: [t("Show all rooms", "सभी कमरे"), no] },
    );
  }
  const match = available.find((r) => r.id === a.kind);
  if (!match) {
    const sold = a.kind;
    delete a.kind;
    a.step = "kind";
    const msg = tooSmall
      ? t("You’ll need a larger room. ", "बड़ा कमरा चाहिए। ")
      : sold && freeRooms.some((r) => r.id === sold)
        ? t("That room exceeds your budget. ", "वह कमरा आपके बजट से बाहर है। ")
        : sold
          ? t("That room is sold out. ", "वह कमरा उपलब्ध नहीं है। ")
          : "";
    return out(
      msg +
        t("For " + period + ", I have ", period + " के लिए ") +
        available.map((r) => r.label + " " + money(r.total)).join(", ") +
        t(" total. Which would you like?", " कुल किराया है। कौन सा कमरा लेंगे?"),
      "Availability checked",
      { options: available },
    );
  }
  const total = calculate_price(match, stay);
  const intro = t(
    "The " +
      match.label +
      " is available for " +
      nights(stay) +
      " night" +
      (nights(stay) > 1 ? "s" : "") +
      " at " +
      money(match.price) +
      " per night, " +
      money(total) +
      " total with breakfast. ",
    match.label + " उपलब्ध है। नाश्ते सहित कुल किराया " + money(total) + " है। ",
  );
  if (!a.name) {
    a.step = "name";
    return out(
      intro +
        t("What name should I use for the demo?", "डेमो बुकिंग किस नाम से करूँ?"),
      "Availability checked",
      { ask: "name", info: period, choices: ["Riya Shah"] },
    );
  }
  if (!a.pin)
    return ask(
      "pin",
      t(
        "Thanks, " +
          a.name +
          ". What are the last four digits of a fictional phone number?",
        "डेमो फ़ोन नंबर के अंतिम चार अंक बताइए।",
      ),
      ["4826"],
    );
  if (old === "edit" && !signals)
    return out(
      t(
        "Please tell me the new dates, guest count or room type.",
        "नई तारीख, मेहमानों की संख्या या कमरे का प्रकार बताइए।",
      ),
    );
  const review = confirm(
    t(
      a.action === "modify"
        ? "Update this booking for "
        : "Please confirm this demo booking for ",
      a.action === "modify" ? "बदलाव की पुष्टि करें। " : "डेमो बुकिंग की पुष्टि करें। ",
    ) +
      a.name +
      " · " +
      details({ ...a, price: total }) +
      t(" · phone ending ", " · फ़ोन के अंतिम अंक ") +
      a.pin +
      "?",
  );
  return { ...review, stay: itinerary({ ...stay, price: total }) };
}

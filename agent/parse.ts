import { shift, today } from "./hotels";
const numbers: Record<string, string> = {
  one: "1",
  two: "2",
  three: "3",
  four: "4",
  five: "5",
  six: "6",
  seven: "7",
  eight: "8",
  nine: "9",
  zero: "0",
  ek: "1",
  do: "2",
  teen: "3",
  char: "4",
  chaar: "4",
  paanch: "5",
  panch: "5",
};
export function normalize(raw: string) {
  return raw
    .toLowerCase()
    .replace(/[०-९]/g, (n) => String(n.charCodeAt(0) - 2406))
    .replace(/[’]/g, "'")
    .replace(
      /एक|दो|तीन|चार|पांच|पाँच|छह/g,
      (n) =>
        (({ एक: 1, दो: 2, तीन: 3, चार: 4, पांच: 5, पाँच: 5, छह: 6 }) as any)[n],
    )
    .replace(
      /\b(one|two|three|four|five|six|seven|eight|nine|zero|ek|teen|char|chaar|paanch|panch|do(?= (?:log|raat|din|guest|aadmi)))\b/g,
      (k) => numbers[k],
    )
    .replace(
      /\b(a couple|both of us|me and my wife|me and my husband|my partner and i)\b/g,
      "2 guests",
    )
    .replace(/आज/g, "today")
    .replace(/कल/g, "tomorrow")
    .replace(/वीकेंड|सप्ताहांत/g, "weekend")
    .replace(
      /जनवरी|फ़?रवरी|मार्च|अप्रैल|मई|जून|जुलाई|अगस्त|सितंबर|अक्टूबर|नवंबर|दिसंबर/g,
      (s) =>
        [
          "jan",
          "feb",
          "mar",
          "apr",
          "may",
          "jun",
          "jul",
          "aug",
          "sep",
          "oct",
          "nov",
          "dec",
        ][
          [
            "जनवरी",
            "फरवरी",
            "मार्च",
            "अप्रैल",
            "मई",
            "जून",
            "जुलाई",
            "अगस्त",
            "सितंबर",
            "अक्टूबर",
            "नवंबर",
            "दिसंबर",
          ].indexOf(s.replace("़", ""))
        ] || s,
    )
    .replace(/\b(th|st|nd|rd)\b/g, "")
    .replace(/(\d)(th|st|nd|rd)\b/g, "$1")
    .replace(/\s+/g, " ")
    .trim();
}
const mons = "jan feb mar apr may jun jul aug sep oct nov dec".split(" ");
const m = "(" + mons.join("|") + ")[a-z]*";
const dd = (n: number) => String(n).padStart(2, "0");
export function dates(text: string, now = today()) {
  let s = text
    .replace(/, */g, " ")
    .replace(/\s+/g, " ")
    .replace(/(\d{1,2}) +(of) +/g, "$1 ");
  const result: string[] = [];
  const yr = Number(now.slice(0, 4));
  const candidate = (month: number, d: number, y?: string) => {
    const suffix = "-" + dd(month) + "-" + dd(d);
    let year = y ? Number(y) : Number((result.at(-1) || now).slice(0, 4));
    if (
      !y &&
      ((!result.length && year + suffix < now) ||
        (result.length && month === 1 && result[0].slice(5, 7) === "12"))
    )
      year++;
    result.push(year + suffix);
  };
  if (/\bweekend\b/.test(s)) {
    let days = (6 - new Date(now).getUTCDay() + 7) % 7;
    if (s.includes("next weekend")) days += 7;
    return [shift(now, days), shift(now, days + 2)];
  }
  const join = " *(?:-|–|to|until|through|till|se|से|and|&|aur) *";
  s = s.replace(
    new RegExp(
      "\\b" +
        m +
        " +(\\d{1,2})" +
        join +
        "(\\d{1,2})\\b(?: +(20\\d\\d))?(?![-/])",
      "g",
    ),
    (all, mo, a, b, y, offset) => {
      if (new RegExp("^ +" + m).test(s.slice(offset + all.length))) return all;
      return (
        mo +
        " " +
        a +
        (y ? " " + y : "") +
        " to " +
        mo +
        " " +
        b +
        (y ? " " + y : "")
      );
    },
  );
  s = s.replace(
    new RegExp(
      "\\b(\\d{1,2})" + join + "(\\d{1,2}) +" + m + "\\b(?: +(20\\d\\d))?",
      "g",
    ),
    (all, a, b, mo, y, offset) => {
      if (offset && /[\d/-]$/.test(s.slice(0, offset))) return all;
      return (
        mo +
        " " +
        a +
        (y ? " " + y : "") +
        " to " +
        mo +
        " " +
        b +
        (y ? " " + y : "")
      );
    },
  );
  const days = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];
  const pattern = new RegExp(
    "\\b(?:20\\d\\d-\\d\\d-\\d\\d|\\d{1,2}/\\d{1,2}(?:/20\\d\\d)?|day after tomorrow|tomorrow|today|tonight|(?:" +
      days.join("|") +
      ")[a-z]*day|" +
      m +
      " +\\d{1,2}(?: +20\\d\\d)?|\\d{1,2} +" +
      m +
      "(?: +20\\d\\d)?)\\b",
    "g",
  );
  for (const [token] of s.matchAll(pattern)) {
    if (token.includes("-")) result.push(token);
    else if (token.includes("/")) {
      const [d, month, y] = token.split("/");
      candidate(+month, +d, y);
    } else if (
      ["today", "tonight", "tomorrow", "day after tomorrow"].includes(token)
    )
      result.push(
        shift(now, token === "tomorrow" ? 1 : token.startsWith("day") ? 2 : 0),
      );
    else if (days.includes(token.slice(0, 3))) {
      const start = result.at(-1) || now;
      const plus =
        (days.indexOf(token.slice(0, 3)) - new Date(start).getUTCDay() + 7) % 7;
      result.push(shift(start, plus || 7));
    } else {
      let [a, b, y] = token.split(" ");
      if (/^\d/.test(a)) [a, b] = [b, a];
      candidate(mons.indexOf(a.slice(0, 3)) + 1, +b, y);
    }
  }
  return result;
}
export function party(s: string) {
  const adults = s.match(
    /\b(\d{1,2}) *(?:guests?|people|adults?|persons?|of us|pax|log|members?|लोग|व्यक्ति|मेहमान)/,
  );
  const kids = s.match(/\b(\d{1,2}) *(?:kids?|children|child|बच्चे|बच्चा)/);
  if (adults) return +adults[1] + Number(kids?.[1] || 0);
  const n = s.match(
    /(?:\bfor|we(?:'re| are|'ll be| will be)|there (?:are|will be)|make (?:that|it)|family of|party of|hum|guests?|हम) +(\d{1,2})\b(?! *(?:night|day|room|jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec|raat|रात|to \d|until \d|through \d|se \d|[-/]))/,
  );
  return n ? Number(n[1]) : /\b(solo|alone|just me)\b/.test(s) ? 1 : undefined;
}
export const kindOf = (s: string) =>
  /family suite|^family\b|suite|family room|फैमिली|सुइट|सूट/.test(s)
    ? "family"
    : /deluxe|delux|de luxe|sea view|ocean|luxury|डीलक्स|डिलक्स|समुद्र/.test(s)
      ? "deluxe"
      : /standard|cheapest|cheap|affordable|budget|garden|स्टैंडर्ड|सस्ता/.test(s)
        ? "standard"
        : "";
export const consent = (s: string) =>
  /^(?:(?:yes|yeah|sure|ok(?:ay)?|yep|haan|ha|हां|हाँ|जी)[ ,]*)?(?:i |please )?(?:confirm(?:ed)?(?: (?:it|booking|my booking|the booking|cancellation|changes|the changes|reservation))?|go ahead|book it|cancel it|do it|पक्का करें|कन्फर्म|कर दीजिए|कर दो)?(?: please)?[.!। ]*$/.test(
    s,
  ) &&
  /yes|yeah|sure|ok|yep|haan|^ha\b|हां|हाँ|जी|confirm|go ahead|book it|cancel it|do it|पक्का|कन्फर्म|कर दीजिए|कर दो/.test(
    s,
  );

// A price constraint must be explicit so a phone suffix or a year is never treated as a budget.
export function budget(text: string) {
  const m = text.match(
    /(?:\b(under|below|less than|up to|at most|max(?:imum)?(?: of)?|within|budget(?: of| is)?|no more than)\s*(?:(?:₹|inr|rs\.?)\s*)?|बजट\s*(?:₹\s*)?)(\d[\d,]*(?:\.\d+)?)(?:\s*(k|thousand|हज़ार|हजार)\b)?/i,
  );
  if (!m) return;
  const amount = Math.round(
    Number(m[2].replaceAll(",", "")) * (m[3] ? 1000 : 1),
  );
  if (!Number.isSafeInteger(amount) || amount <= 0) return;
  return {
    amount,
    strict: ["under", "below", "less than"].includes(m[1]),
    nightly: /(?:per|each|every|a|\/)\s*night\b|nightly|प्रति रात/.test(text),
  };
}

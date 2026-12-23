import type { Hotel } from "../agent/hotels";
import type { Itinerary } from "../agent/session";

// A hotel stay is an all-day interval. Calendar end dates are exclusive.
export function calendarFile(h: Hotel, id: string, stay: Itinerary) {
  const date = (s: string) => s.replaceAll("-", "");
  const title = h.rooms.find((r) => r.id === stay.kind)!.label;
  return [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//StayDesk AI//Guest Demo//EN",
    "BEGIN:VEVENT",
    "UID:" + id + "@staydesk-ai.vercel.app",
    "DTSTAMP:" +
      new Date()
        .toISOString()
        .replace(/[-:]/g, "")
        .replace(/\.\d+Z$/, "Z"),
    "DTSTART;VALUE=DATE:" + date(stay.arrival),
    "DTEND;VALUE=DATE:" + date(stay.departure),
    "SUMMARY:Demo stay at " + h.name,
    "LOCATION:" + h.location.replaceAll(",", "\\,"),
    "DESCRIPTION:" +
      title +
      " · " +
      id +
      "\\nCheck-in " +
      h.arrive +
      " IST · Check-out " +
      h.leave +
      " IST",
    "END:VEVENT",
    "END:VCALENDAR",
    "",
  ].join("\r\n");
}

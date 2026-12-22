export const hotels = [
  {
    id: "AZR",
    name: "Azure Bay Resort & Spa",
    city: "Goa, India",
    arrive: "2 PM",
    leave: "11 AM",
    pool: "7 AM to 9 PM",
    transfer: 1200,
    bed: 800,
    cutoff: 48,
    breakfast: "7 to 10:30 AM",
    dining: "Saffron Terrace",
    spa: "10 AM to 7 PM",
    location: "Candolim, North Goa",
    rooms: [
      {
        id: "standard",
        label: "Standard Room",
        price: 2999,
        capacity: 2,
        count: 10,
        detail: "Queen bed · Garden view",
      },
      {
        id: "deluxe",
        label: "Deluxe Room",
        price: 4500,
        capacity: 2,
        count: 8,
        detail: "King bed · Sea view",
      },
      {
        id: "family",
        label: "Family Suite",
        price: 7999,
        capacity: 4,
        count: 4,
        detail: "Two bedrooms · Lounge",
      },
    ],
  },
  {
    id: "PNE",
    name: "Pinecrest Lodge",
    city: "Manali, India",
    arrive: "1 PM",
    leave: "10 AM",
    pool: "",
    transfer: 2100,
    bed: 1050,
    cutoff: 72,
    breakfast: "8 to 11 AM",
    dining: "Cedar Kitchen",
    spa: "",
    location: "Old Manali, Himachal Pradesh",
    rooms: [
      {
        id: "standard",
        label: "Standard Room",
        price: 3499,
        capacity: 2,
        count: 5,
        detail: "Queen bed · Forest view",
      },
      {
        id: "deluxe",
        label: "Deluxe Room",
        price: 5100,
        capacity: 2,
        count: 3,
        detail: "King bed · Valley view",
      },
      {
        id: "family",
        label: "Family Suite",
        price: 9200,
        capacity: 4,
        count: 2,
        detail: "Two bedrooms · Lounge",
      },
    ],
  },
];
export type Hotel = (typeof hotels)[number];
export type Room = Hotel["rooms"][number];
export const money = (n: number) => "₹" + n.toLocaleString("en-IN");
export const today = () =>
  new Date(Date.now() + 19800000).toISOString().slice(0, 10);
export const shift = (day: string, n: number) =>
  new Date(Date.parse(day) + 86400000 * n).toISOString().slice(0, 10);
export const fmt = (day: string) =>
  new Date(day + "T00:00:00Z").toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
export const greeting = (h: Hotel, hi: boolean) =>
  hi
    ? "नमस्ते! " + h.name + " में आपका स्वागत है। मैं आयरा हूँ। मैं आपकी कैसे मदद कर सकती हूँ?"
    : "Welcome to " +
      h.name +
      "! I’m Aira, your AI receptionist. How can I help you today?";
export function policies(h: Hotel) {
  return [
    ["Check-in", h.arrive],
    ["Check-out", h.leave],
    ["Breakfast", h.breakfast + " · Included"],
    ["Pool", h.pool || "Unavailable"],
    ["Restaurant", h.dining],
    ["Spa", h.spa || "Unavailable"],
    ["Airport pickup", money(h.transfer) + " per trip"],
    ["Extra bed", money(h.bed) + " per night"],
    ["Wi-Fi", "Complimentary"],
    ["Pets", "Not permitted"],
    ["Early arrival", "Subject to availability"],
    ["Free cancellation", "Until " + h.cutoff + " hours before check-in"],
  ];
}

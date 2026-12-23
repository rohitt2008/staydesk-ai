# Architecture

Vercel serves the React application and proxies guest requests to the Node service on Render. The Render URL also serves the same interface directly. The two origins use the same server and allocate separate browser visitor IDs. The independent Worker demo has its own D1 database.

```mermaid
flowchart TD
  Guest[Guest browser] -->|Vercel site| Proxy[Same-origin rewrite]
  Proxy --> Desk[Render desk API]
  Guest -->|Render site| Desk
  Guest -->|Default audio| Speech[Browser speech recognition]
  Speech -->|Final transcript| Guest
  Guest <-->|Optional WebRTC| Live[LiveKit room]
  Live <-->|Audio| Media[Python agent with Silero, Deepgram and Cartesia]
  Media -->|Final turn| Desk
  Desk --> Dialog[Dialogue and validation]
  Dialog --> Intent[Local intent classifier]
  Dialog -.->|Optional| Model[OpenAI tool selection]
  Dialog --> Policy[Property catalogue]
  Dialog --> Tools[Reservation and service tools]
  Tools --> DB[(SQLite on Render)]
  DB --> Dash[Dashboard queries]
  Dialog --> Reply[Validated result]
  Reply -->|Text and speech synthesis| Guest
  Reply -->|Optional voice reply| Media
```

## Comparing rooms and continuing by voice

The date picker calls the availability operation with a property, browser visitor ID, check-in, check-out and party size. It uses the same date validator and SQL inventory query as the conversation. No room is held. Changing any field invalidates the earlier response. Selecting a quote submits a guest message to Aira, which repeats the inventory check. The server calculates every total again when saving the booking.

The browser serializes final speech transcripts. Corrections received while a turn is in progress wait for that turn to finish. An early affirmative is held in the composer for review, so it cannot authorize an action the guest has yet to see. Changing property or closing the call discards queued speech. Browser profiles with storage disabled keep a temporary visitor ID for that page only.

## One booking

1. The client sends a visitor ID, property, session ID and fresh turn UUID. Server-owned state holds the pending stay. The client cannot submit a precomputed total or a write instruction.
2. The server classifies the question, merges new dates, room type and guest count, validates the date range and applies occupancy constraints. It reads available inventory and calculates a quote using integer rupees.
3. The guest supplies a fictional name and phone suffix. Aira presents the stay for review. A correction produces a fresh quote or follow-up question. Only an explicit affirmative response to the pending review can apply the change.
4. SQLite selects a free room and inserts the reservation inside a single write statement. An overlap means an earlier arrival than the requested departure and a later departure than the requested arrival. A room can turn over on checkout day.
5. A unique mutation key and stored turn result protect against retries. The mutation key belongs to the review. A separate same-guest overlap check guards repeated booking attempts with new keys. A per-call revision serializes in-flight turns. A booking version prevents stale updates.
6. Retrieval, modification and cancellation require a matching visitor ID, property, booking ID and demo phone suffix. The last two actions require another explicit confirmation. Dashboard data is limited to this browser's workspace.

## Files

- `agent/hotels.ts` contains the two properties, inventory, rates and policies.
- `agent/language.ts` performs weighted nearest-neighbour matching with a small bilingual example corpus and an optional model router. Only known tools have code paths. Generated text cannot supply a price or a booking ID.
- `agent/session.ts` and `agent/parse.ts` manage routing, validation prompts, confirmations and language-specific responses.
- `agent/tools.ts`, `db/sqlite.ts` and `drizzle/` implement the data layer. The five tables store rooms, reservations, calls, turns and service requests. Guest verification lives with the reservation. Tool events and timing live with each turn.
- `agent/api.ts` validates all requests and issues optional two-minute LiveKit room credentials. `agent/main.py` bridges final speech turns to this same API.
- `app/voice.ts` handles streaming browser events, playback, barge-in, mute, LiveKit audio tracks and cleanup.


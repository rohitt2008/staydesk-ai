# Evaluation

Run on 22 December 2026 with Node 24.24 and Python 3.12. Results describe a demo with fictional inventory. No paid provider key was used.

| Check | Result | Scope |
| --- | --- | --- |
| TypeScript scenarios | 23 of 23 passed | Node test runner, SQLite, synthetic speech events and a local token |
| Python media adapter | 1 of 1 passed | Real LiveKit classes with simulated HTTP, room and voice output |
| Browser text session | 9 guest turns | Two policies, quote, correction, review, booking, Hindi, request and dashboard |
| Concurrent last suite | 1 of 5 obtained it | Five worker threads with separate connections, one SQLite file, three of four suites pre-filled |
| Repeated scripted itinerary | 40 of 40 completed | Same eight turns in a fresh visitor workspace per run |
| Handler timings | 0.661 ms median, 1.531 ms p95 | 320 in-process turns with in-memory SQLite. Excludes network, model and audio |
| Browser preview server timing | 10 ms average | Dashboard reading over the nine-turn browser walkthrough on a local D1 emulator |
| Voice response latency | Unmeasured | Browser denied microphone permission. The text fallback remained usable |
| Interruption recovery | Unmeasured with real audio | Synthetic browser events verified cancellation and delivery of the new transcript |

The repeated itinerary is a regression benchmark. It cannot estimate success on spontaneous speech. Hosted D1 and external model timings will differ. The dashboard uses the browser's detected speech end through the synthesis playback-start event when both are available. This is a proxy for audible onset. The interruption metric times an interruption through its final transcript. An em dash means no sample was available.

## Scenario coverage

| Tests | What they exercise |
| --- | --- |
| 1–2 | Check-in and pool policies, with a different answer at Pinecrest |
| 3–5 | Deluxe price and consent gate, sold-out alternative, invalid dates |
| 6–7 | Capacity, corrected dates and declined confirmation |
| 8–10 | Interruption and mute events, Hindi and Hinglish, unknown policy and escalation |
| 11–13 | Housekeeping resolution, wrong verification, cancellation and retries |
| 14–16 | Last-room contention, simulated model outage and visitor isolation |
| 17–18 | Instruction override and payment boundaries, closed-session behavior |
| 19–21 | Verified lookup and modification, urgent ticket, half-open date ranges |
| 22–23 | Tool validation and restricted LiveKit room token |

## Reproduction

Run `npm test` and `node --import tsx tests/benchmark.ts`. The optional Python adapter test is described in the README. The last-suite test synchronizes five workers at an atomic gate before the write.

To measure audio, open a fresh conversation in Chrome with microphone access and headphones. Ask a short question, interrupt the reply with another question, end the call and inspect the dashboard. Repeat in Hindi with a matching device voice. Keep the test conditions and browser version with any timing report.

## Limits

- Voice recognition, voice quality and speech-end events depend on the browser, selected language, operating system and network. Some browsers will offer text only. LiveKit, Deepgram, Cartesia and OpenAI have not been tested with billable credentials.
- The built-in English/Hindi dialogue handles common intents and date formats. It can miss free-form or compound requests. Check the read-back carefully. Weekend means Saturday through Monday in Indian time. The demo accepts one room, one to four guests, and one to thirty nights.
- Each browser visitor has a separate mock inventory. The four phone digits are fictional. They are stored for verification, not a production login. Conversations may include free text. Do not enter real personal data. Clearing site data loses the local access ID and does not delete the server records.
- No payment, phone transfer, external hotel integration, actual housekeeping or emergency dispatch takes place. No fee is charged, including on late cancellation.
- The dashboard is a sandbox for the current visitor. Refresh happens on entry and every 6.5 seconds. Up to 100 records per list are displayed. The call timer can differ from the stored span if a tab exits abruptly.
- Server limits include 45 new sessions per browser ID per hour, 60 turns, 15 minutes idle and 10 minutes for voice sessions. These are demo controls. Before exposing paid services, add identity, operator roles, rate limits independent of the browser ID, a spending cap, retention and deletion rules, and an audited recovery path for interrupted requests.


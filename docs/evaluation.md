# Evaluation

Run on 23 December 2026 with Node 24.24 and Python 3.12. Results describe a demo with fictional inventory. No paid provider key was used.

| Check | Result | Scope |
| --- | --- | --- |
| TypeScript tests | 37 of 37 passed | 32 scenarios, three HTTP and media checks and two client tests |
| Python media adapter | 1 of 1 passed | Real LiveKit classes with simulated HTTP, room and voice output |
| Chromium browser | Two complete journeys at 1366 × 900 and 375 × 812 | Availability, consent gate, calendar, service request, dashboard, verification, modification, cancellation, second hotel and Hindi |
| Concurrent last suite | 1 of 5 obtained it | Five worker threads with separate connections, one SQLite file, three of four suites pre-filled |
| Repeated scripted itinerary | 40 of 40 completed | Same eight turns in a fresh visitor workspace per run |
| Handler timings | 0.625 ms median, 1.630 ms p95 | 320 in-process turns with in-memory SQLite. Excludes network, model and audio |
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
| 24–25 | Reopening a file-backed database and blocking conflicting reschedules |
| 26–28 | Live planner reads, visitor isolation, stopping a draft and speaking verification digits |
| 29–32 | Price ceilings, count corrections, interrupted reviews and conflicting confirmations |
| HTTP | Invalid JSON, body limits, request origin, database readiness and video ranges |
| Client | A proxy loading page, a lost reply and an ended session do not cause silent retries. Disabled storage falls back to a per-page visitor ID |

## Reproduction

Run `npm test` and `node --import tsx tests/benchmark.ts`. The optional Python adapter test is described in the README. The last-suite test synchronizes five workers at an atomic gate before the write.

With the server running, use `npm run smoke -- http://127.0.0.1:8080` or substitute a deployed origin. The local production build passed this check. It opens an isolated chat, checks the pool of available rooms for two and then three guests, checks the dashboard and ends the chat without creating a booking. It also checks database readiness and MP4 byte ranges.

### Browser journeys

Run a local server with `npm start`. In a separate terminal use a Python environment with Playwright and Chromium installed. The browser checks create fictional reservations and tickets in a fresh visitor workspace on localhost. They never target a deployed property.

```bash
python -m pip install playwright
python -m playwright install chromium
python tests/browser.py
```

Set `STAYDESK_CHROME` to an existing Chromium executable to use that build instead. The voice test feeds simulated speech events into the real interface and checks the resulting API-backed room quote, mute state and interruption handling. The two-minute walkthrough uses actual browser captures, demo details and on-screen captions.

To measure audio, open a fresh conversation in Chrome with microphone access and headphones. Ask a short question, interrupt the reply with another question, end the call and inspect the dashboard. Repeat in Hindi with a matching device voice. Keep the test conditions and browser version with any timing report.

## Limits

- Voice recognition, voice quality and speech-end events depend on the browser, selected language, operating system and network. Some browsers will offer text only. LiveKit, Deepgram, Cartesia and OpenAI have not been tested with billable credentials.
- The built-in English/Hindi dialogue handles common intents and date formats. It can miss free-form or compound requests. Check the read-back carefully. Weekend means Saturday through Monday in Indian time. The demo accepts one room, one to four guests, and one to thirty nights.
- Each browser visitor has a separate mock inventory. The four phone digits are fictional. They are stored for verification, not a production login. Conversations may include free text. Do not enter real personal data. Clearing site data loses the local access ID and does not delete the server records.
- No payment, phone transfer, external hotel integration, actual housekeeping or emergency dispatch takes place. No fee is charged, including on late cancellation.
- The dashboard is a sandbox for the current visitor. Refresh happens on entry and 6.5 seconds after the previous response. Up to 100 records per list are displayed. The call timer can differ from the stored span if a tab exits abruptly.
- Server limits include 45 new sessions per browser ID per hour, 60 turns, 15 minutes idle and 10 minutes for voice sessions. These are demo controls. Before exposing paid services, add identity, operator roles, rate limits independent of the browser ID, a spending cap, retention and deletion rules, and an audited recovery path for interrupted requests.


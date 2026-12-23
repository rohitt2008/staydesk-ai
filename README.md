# StayDesk AI

[Try StayDesk on Vercel](https://staydesk-ai.vercel.app) · [Open directly on Render](https://staydesk-ai.onrender.com) · [Watch the two-minute text walkthrough](https://staydesk-ai.vercel.app/staydesk-tour.mp4) · [Architecture](docs/architecture.md) · [Evaluation](docs/evaluation.md)

Aira is a bilingual voice and text receptionist for two fictional hotels. Ask about the pool, change a guest count halfway through a quote, confirm a simulated stay, then open the dashboard to see exactly what was saved.

[![The Azure Bay receptionist, live transcript and three room types](docs/receptionist.webp)](https://staydesk-ai.vercel.app)

## Try it in two minutes

Open the demo in Chrome. Allow about a minute for the first reply after inactivity. Use the same link throughout a session because each site has a separate visitor identity. For speech, select English or Hindi, use headphones, press **Start call** and allow microphone access. Text and the speaker button beside each reply also work independently of the microphone. Speech availability varies by device.

1. Ask “When is check-in? Is breakfast included?”
2. Ask “Do you have a Deluxe room for two adults this weekend?” Expect ₹9,000 for two nights at Azure Bay.
3. Say “Actually, we’re three guests.” Aira should keep the dates and offer a Family Suite for ₹15,998.
4. Select the suite, then use **Riya Shah** and **4826** as the fictional details. Check the read-back before choosing **Confirm**.
5. Save the generated booking ID. Ask “पूल कितने बजे खुलता है?” and “Please send extra towels to room 204.”
6. Open **Dashboard**. Check the reservation, resolve the request and inspect the conversation history.

For a later change, enter “Modify booking AZR-XXXXXX 4826” using the actual ID. Provide the new dates and confirm. “Find booking” and “Cancel booking” also accept the ID and four digits. Use the same browser and property.

### Other ways to explore

- **Compare rooms.** Open **Check dates** and add a third guest. The list updates from the current inventory. Select a room to carry those dates and guests into the conversation.
- **Test a constraint.** Ask “A room for two this weekend under ₹6,000 total”, then “Actually, up to ₹4,500 per night”. Aira recalculates the matching options.
- **Manage a stay.** Open a reservation in **Dashboard**. You can add the stay to a calendar, change it or cancel it. Changes return to Aira for verification and confirmation. The calendar download is a snapshot and does not sync automatically.
- **Review the interaction.** Download your current transcript or open a past conversation in **Dashboard**. Booking IDs and contact digits may be present in local downloads.

**Demo data only.** No money is collected and no real hotel staff are contacted. StayDesk stores transcripts and reservation data. Never supply a real phone number, a payment card or other sensitive details.

## Run locally

Use Node 24.x. No keys are needed for browser mode.

```bash
git clone https://github.com/rohitt2008/staydesk-ai.git
cd staydesk-ai
npm ci
npm start
```

Open [localhost on port 8080](http://localhost:8080). The first start builds the React UI and initializes `staydesk.db` from the SQL migration. Set `PORT` or `STAYDESK_DB` to override the defaults. After building, `npm run serve` restarts the server without rebuilding.

```bash
npm test
node --import tsx tests/benchmark.ts
# With the server running in another terminal
npm run smoke
```

The 37 TypeScript tests include five independent SQLite workers competing for the last Family Suite. The benchmark runs the same eight-turn booking and service conversation 40 times. See [test conditions and limitations](docs/evaluation.md).

## How it works

```mermaid
flowchart TD
  Browser[React guest interface] -->|Speech or text| API[Desk API]
  Browser <-->|Optional audio| LiveKit[LiveKit Agents]
  LiveKit -->|Transcribed turn| API
  API --> State[Conversation state]
  State --> Facts[Hotel policies]
  State --> Tools[Validated tools]
  Tools --> DB[(SQLite inventory and history)]
  DB --> Dashboard[Dashboard]
  State -->|Grounded reply| Browser
```

The public demo uses browser speech, a local intent classifier and a state machine. The server computes prices and requires review before booking changes. Both links above use the Node API and SQLite on Render. An [independent demo](https://staydesk-aira.blithepatio64.chatgpt.site) runs with a Worker and D1 and has separate data.

## Optional provider-backed voice

You can enable either the OpenAI router or LiveKit independently. Copy `.env.example` to `.env` and keep it out of Git.

- **OpenAI routing.** Set `OPENAI_API_KEY` on the Node server for model-assisted intent and hotel information tool selection. Critical write decisions stay in the state machine. If the provider fails or times out, the local classifier handles the turn.
- **LiveKit.** Set `LIVEKIT_URL`, `LIVEKIT_API_KEY` and `LIVEKIT_API_SECRET` for both processes. Set `DEEPGRAM_API_KEY`, `CARTESIA_API_KEY` and optionally `CARTESIA_VOICE_ID` for the Python worker. Set `STAYDESK_ORIGIN` to the Node server's reachable origin. Localhost works when both processes run on the same computer.

In a second terminal, from the repository root, run the following with Python 3.12.

```bash
python3.12 -m venv .venv
source .venv/bin/activate
python -m pip install -r agent/requirements.txt
python -m unittest discover -s tests -p '*_test.py'
python -m agent.main download-files
python -m agent.main dev
```

Restart the Node server and begin a fresh voice call. The browser gets a two-minute token for a single room. The Python worker uses Silero for voice activity, Deepgram for multilingual transcription and Cartesia for synthesis. It sends final turns to the same desk API used by text chat.

The hosted demo has no paid voice or LLM keys. The adapter was tested with mocked network and media peers. Real provider latency, recognition accuracy and acoustic interruption recovery still require a live test.

## Deployment notes

The Vercel project builds the Vite frontend from the repository root. The rewrites in `vercel.json` send only `/api/desk` and `/healthz` to Render. To deploy your own copy, replace both destinations with your Render service URL before importing the repository into Vercel.

Render runs a single Node 24 web service on the free plan in Singapore. It builds with `npm ci --include=dev && npm run build` and starts with `npm run serve`. The process listens on `0.0.0.0` at Render’s assigned port. The [readiness check](https://staydesk-ai.onrender.com/healthz) reads the room table without opening a guest session.

**Demo storage is temporary.** Render stores the database at `/tmp/staydesk.db`. A restart, redeployment or idle spin-down resets it. For long-lived bookings, mount durable storage and set `STAYDESK_DB` to a file on that volume. For local use, the default database survives restarts.

Test either origin with `npm run smoke -- https://staydesk-ai.vercel.app` or `npm run smoke -- https://staydesk-ai.onrender.com`. Keep voice credentials on the server and run the optional Python worker separately. Browser speech may send audio to the browser vendor. Add authentication and independent cost limits before making paid integrations public.

Each browser profile has a separate demo workspace. The dashboard is for exploring your own simulated actions. The four-digit check is a demonstration of the verification flow. It is unsuitable for real hotel accounts.

The resort and room imagery is AI-generated. The walkthrough uses actual browser captures from a text session, with captions and an original instrumental track.


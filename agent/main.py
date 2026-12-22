"""Optional LiveKit media worker. The TypeScript service owns all booking state."""
import asyncio
import os
import re
import uuid
import json
from typing import Literal

import aiohttp
from dotenv import load_dotenv
from livekit.agents import Agent, AgentServer, AgentSession, JobContext, StopResponse, cli, llm
from livekit.plugins import cartesia, deepgram, silero
from pydantic import BaseModel, Field

load_dotenv()
server = AgentServer()


class Dispatch(BaseModel):
    owner: uuid.UUID
    call: uuid.UUID
    hotel: Literal["AZR", "PNE"]
    lang: Literal["en", "hi"]
    greeting: str = Field(max_length=300)


class Aira(Agent):
    def __init__(self, ctx: JobContext, config: Dispatch, client: aiohttp.ClientSession):
        super().__init__(instructions=(
            "You are Aira, a bilingual hotel receptionist. Speak only the desk's validated "
            "reply. Never take payments or claim a real transfer. Bookings are simulations."
        ))
        self.ctx, self.config, self.client = ctx, config, client
        self.url = os.environ["STAYDESK_ORIGIN"].rstrip("/") + "/api/desk"

    async def publish(self, **event):
        await self.ctx.room.local_participant.publish_data(
            json.dumps(event, ensure_ascii=False).encode(), topic="aira", reliable=True
        )

    async def on_user_turn_completed(self, turn_ctx: llm.ChatContext, new_message: llm.ChatMessage):
        # Run on final utterances only. Speculative generation must never mutate inventory.
        guest = (new_message.text_content or "").strip()
        if not guest:
            raise StopResponse()
        payload = self.config.model_dump(mode="json", exclude={"greeting"})
        payload.update(op="turn", mode="Voice", message=guest, key=str(uuid.uuid4()))
        await self.publish(state="Thinking", partial=guest)
        try:
            async with self.client.post(self.url, json=payload) as res:
                res.raise_for_status()
                reply = await res.json()
                if "text" not in reply:
                    raise ValueError("invalid reply")
        except (aiohttp.ClientError, asyncio.TimeoutError, ValueError):
            reply = {"text": "I couldn't verify that. Please check the dashboard before retrying.",
                     "hi": False, "tool": "Connection interrupted"}
        await self.publish(partial="", guest=guest, reply=reply)
        sentence = re.sub(r"₹([0-9,]+)", lambda m: m[1].replace(",", "") + " rupees", reply["text"])
        sentence = re.sub(r"(AZR|PNE)-(\d+)", lambda m: " ".join(m[1]+m[2]), sentence)
        self.session.say(sentence.replace("·", ","), allow_interruptions=True)
        raise StopResponse()


@server.rtc_session(agent_name="aira")
async def entry(ctx: JobContext):
    config = Dispatch.model_validate_json(ctx.job.metadata)
    if ctx.room.name != "staydesk-" + str(config.call):
        raise ValueError("Unexpected room")
    await ctx.connect()
    client = aiohttp.ClientSession(timeout=aiohttp.ClientTimeout(total=9))
    agent = Aira(ctx, config, client)
    session = AgentSession(
        vad=silero.VAD.load(),
        stt=deepgram.STT(model="nova-3", language="multi", interim_results=True, smart_format=True),
        tts=cartesia.TTS(model="sonic-3", language=config.lang,
                         voice=os.getenv("CARTESIA_VOICE_ID") or "f786b574-daa5-4673-aa0c-cbe3e8534c02"),
    )
    tasks = set()

    def dispatch(**event):
        task = asyncio.create_task(agent.publish(**event))
        tasks.add(task)
        task.add_done_callback(tasks.discard)

    @session.on("agent_state_changed")
    def state_changed(event):
        dispatch(state=event.new_state.capitalize())

    @session.on("user_input_transcribed")
    def transcript(event):
        if not event.is_final:
            dispatch(partial=event.transcript)

    async def shutdown():
        for task in tasks:
            task.cancel()
        await client.close()

    ctx.add_shutdown_callback(shutdown)
    await session.start(room=ctx.room, agent=agent)
    session.say(config.greeting, allow_interruptions=True)
    # Enforce a hard media lifetime even if the browser tab is abandoned.
    asyncio.get_running_loop().call_later(600, ctx.shutdown, "Demo duration reached")


if __name__ == "__main__":
    cli.run_app(server)


"""Exercise LiveKit's real Python interfaces with fake room and HTTP peers."""
import os
import unittest
import uuid
from unittest.mock import AsyncMock, MagicMock, PropertyMock, patch

from livekit.agents import StopResponse, llm
from agent.main import Aira, Dispatch


class HookTest(unittest.IsolatedAsyncioTestCase):
    async def test_utterance(self):
        config = Dispatch(owner=uuid.uuid4(), call=uuid.uuid4(), hotel="AZR", lang="en", greeting="Hi")
        ctx, client = MagicMock(), MagicMock()
        ctx.room.local_participant.publish_data = AsyncMock()
        response = client.post.return_value.__aenter__.return_value
        response.raise_for_status = MagicMock()
        response.json = AsyncMock(return_value={"text": "Room total ₹9,000.", "tool": "Quote"})
        with patch.dict(os.environ, STAYDESK_ORIGIN="https://example.invalid"), patch.object(
            Aira, "session", new_callable=PropertyMock
        ) as media:
            aira = Aira(ctx, config, client)
            msg = llm.ChatMessage(role="user", content=["How much?"])
            with self.assertRaises(StopResponse):
                await aira.on_user_turn_completed(llm.ChatContext(), msg)
            self.assertEqual(client.post.call_args.kwargs["json"]["message"], "How much?")
            media.return_value.say.assert_called_once_with("Room total 9000 rupees.", allow_interruptions=True)
            self.assertEqual(ctx.room.local_participant.publish_data.await_count, 2)


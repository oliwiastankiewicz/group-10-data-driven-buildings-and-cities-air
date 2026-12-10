"""Local integration fixture: real API/service, fake external model transport."""
import sys
from types import SimpleNamespace

import uvicorn

from backend.config import Settings
from backend.main import create_app
from test_chatbot import FakeMessage


class ModelTransport:
    def __init__(self):
        self.chat = SimpleNamespace(completions=self)

    def create(self, **request):
        messages = request["messages"]
        users = [m["content"] for m in messages if m["role"] == "user"]
        if users[-1] == "simulate provider failure":
            raise RuntimeError("Private fixture provider failure")
        prompt = messages[0]["content"]
        role = "planner" if "The user is an urban planner." in prompt else "driver" if "The user is a delivery driver." in prompt else "citizen"
        message = FakeMessage(f"{role}: {len(users)} turn(s), {users[-1]}. Illustrative data.")
        return SimpleNamespace(choices=[SimpleNamespace(message=message)])


if __name__ == "__main__":
    uvicorn.run(create_app(chat_client=ModelTransport(), settings=Settings()), host="127.0.0.1", port=int(sys.argv[1]), log_level="warning")

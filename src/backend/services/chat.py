"""Conversation orchestration, independent of HTTP and client construction."""
import json
import logging
from threading import RLock

from ..prompts import build_system_prompt
from ..tools import execute_tool, tools

logger = logging.getLogger(__name__)
MAX_TOOL_ROUNDS = 5
MAX_HISTORY_MESSAGES = 40
VALID_ROLES = {"citizen", "delivery_driver", "urban_planner"}


class ChatUnavailable(Exception):
    """The chat service cannot currently accept a request."""


class ChatProviderError(Exception):
    """An external provider failed without exposing its details to the caller."""


class ShadePathChatbot:

    def __init__(self, client, model="openai/gpt-oss-120b", timezone="Europe/Amsterdam"):
        self.client = client
        self.model = model
        self.timezone = timezone
        self.sessions = {}
        self._lock = RLock()

    def get_session(
        self,
        session_id: str,
        user_role: str,
    ) -> list:

        if user_role not in VALID_ROLES:
            raise ValueError(f"Invalid user role: {user_role}")

        if session_id not in self.sessions:
            if len(self.sessions) >= 128:
                raise ChatUnavailable("Conversation capacity reached; restart the local server.")
            self.sessions[session_id] = {
                "role": user_role,
                "messages": [
                    {
                        "role": "system",
                        "content": build_system_prompt(user_role, self.timezone),
                    }
                ],
            }

        session = self.sessions[session_id]

        # Update the role instructions if the role changes.
        if session["role"] != user_role:
            session["role"] = user_role

            session["messages"][0] = {
                "role": "system",
                "content": build_system_prompt(user_role, self.timezone),
            }

        return session["messages"]

    def trim_history(self, messages: list):
        """
        Trim old conversation turns without cutting
        into an assistant tool-call / tool-response sequence.

        Keeps the system message and recent conversation.
        """

        while len(messages) > MAX_HISTORY_MESSAGES:

            # Find the next user message after the system message.
            next_user_index = next(
                (
                    index
                    for index, message in enumerate(messages[2:], start=2)
                    if message.get("role") == "user"
                ),
                None,
            )

            if next_user_index is None:
                break

            del messages[1:next_user_index]

    # ======================================
    # CHAT FUNCTION
    # ======================================

    def _chat(
        self,
        user_message: str,
        session_id: str = "default",
        user_role: str = "citizen",
    ) -> str:

        if not isinstance(user_message, str) or not user_message.strip():
            return "Please enter a message."

        messages = self.get_session(
            session_id,
            user_role,
        )

        # Refresh the clock on every user message.
        messages[0] = {
            "role": "system",
            "content": build_system_prompt(user_role, self.timezone),
        }

        turn_start = len(messages)
        messages.append(
            {
                "role": "user",
                "content": user_message.strip(),
            }
        )

        try:
            # Allow the model to request multiple rounds of tools.
            for _ in range(MAX_TOOL_ROUNDS):

                response = self.client.chat.completions.create(
                    model=self.model,
                    messages=messages,
                    tools=tools,
                    tool_choice="auto",
                )

                assistant_message = response.choices[0].message

                messages.append(assistant_message.model_dump(exclude_none=True))

                # No more tool calls: return the normal answer.
                if not assistant_message.tool_calls:

                    answer = assistant_message.content or (
                        "I couldn't generate a response."
                    )

                    self.trim_history(messages)

                    return answer

                # Execute every requested tool call.
                for tool_call in assistant_message.tool_calls:

                    result = execute_tool(tool_call, self.timezone)

                    messages.append(
                        {
                            "role": "tool",
                            "tool_call_id": tool_call.id,
                            "content": json.dumps(result),
                        }
                    )

            # Prevent endless tool-calling loops.
            logger.warning("Maximum tool rounds reached")

            answer = (
                "I couldn't complete the request after several "
                "tool operations. Please try simplifying your request."
            )

            messages.append(
                {
                    "role": "assistant",
                    "content": answer,
                }
            )

            self.trim_history(messages)

            return answer

        except Exception:
            logger.error("Chat provider request failed")

            # A failed/incomplete tool sequence must not poison the next turn.
            del messages[turn_start:]
            raise ChatProviderError("The chat provider is temporarily unavailable.") from None



    def chat(self, user_message: str, session_id: str = "default", user_role: str = "citizen") -> str:
        # The local demo stores sessions in one process. Serialize turns so two
        # requests cannot interleave a tool sequence or mutate its history.
        with self._lock:
            return self._chat(user_message, session_id, user_role)

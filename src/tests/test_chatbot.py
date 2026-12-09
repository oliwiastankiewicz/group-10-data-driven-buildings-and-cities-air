import os
import json
from types import SimpleNamespace
from unittest.mock import Mock

import pytest

from backend import chatbot

# Set a dummy key before importing chatbot.
# The tests mock the API, so no real Groq key is needed.
os.environ.setdefault("GROQ_API_KEY", "gsk-test-key")

# ==========================================
# TEST HELPERS
# ==========================================


class FakeAssistantMessage:
    def __init__(self, content=None, tool_calls=None):
        self.content = content
        self.tool_calls = tool_calls

    def model_dump(self, exclude_none=True):
        result = {
            "role": "assistant",
            "content": self.content,
        }

        if self.tool_calls:
            result["tool_calls"] = [
                {
                    "id": call.id,
                    "type": "function",
                    "function": {
                        "name": call.function.name,
                        "arguments": call.function.arguments,
                    },
                }
                for call in self.tool_calls
            ]

        return result


def fake_response(message):
    return SimpleNamespace(choices=[SimpleNamespace(message=message)])


def fake_tool_call(name, arguments, call_id="test-call-123"):
    return SimpleNamespace(
        id=call_id,
        function=SimpleNamespace(
            name=name,
            arguments=json.dumps(arguments),
        ),
    )


@pytest.fixture(autouse=True)
def reset_chat_history():
    """Give every test a fresh conversation."""
    chatbot.messages.clear()
    chatbot.messages.append(
        {
            "role": "system",
            "content": chatbot.SYSTEM_PROMPT,
        }
    )


# ==========================================
# TEST 1: GENERAL CHAT RESPONSE
# ==========================================


def test_chat_returns_normal_response(monkeypatch):
    expected_answer = "ShadePath can help you find cooler outdoor routes."

    mock_create = Mock(
        return_value=fake_response(FakeAssistantMessage(content=expected_answer))
    )

    monkeypatch.setattr(chatbot.client.chat.completions, "create", mock_create)

    answer = chatbot.chat("What can ShadePath do?")

    assert answer == expected_answer
    mock_create.assert_called_once()

    # Check that the user and assistant messages are stored.
    assert chatbot.messages[-2]["content"] == "What can ShadePath do?"
    assert chatbot.messages[-1]["content"] == expected_answer


# ==========================================
# TEST 2: COMFORTABLE HOURS FUNCTION
# ==========================================


def test_comfortable_hours_tool(monkeypatch):
    arguments = {
        "location": "City Park",
        "date": "today",
    }

    expected_result = {
        "location": "City Park",
        "comfortable_hours": ["09:00", "10:00", "18:00"],
        "demo_data": True,
    }

    comfortable_mock = Mock(return_value=expected_result)

    monkeypatch.setitem(
        chatbot.available_functions, "comfortable_hours", comfortable_mock
    )

    tool_call = fake_tool_call("comfortable_hours", arguments)

    mock_create = Mock(
        side_effect=[
            fake_response(FakeAssistantMessage(tool_calls=[tool_call])),
            fake_response(
                FakeAssistantMessage(
                    content="The most comfortable hours are 09:00, 10:00 and 18:00."
                )
            ),
        ]
    )

    monkeypatch.setattr(chatbot.client.chat.completions, "create", mock_create)

    answer = chatbot.chat("When is it most comfortable to visit City Park today?")

    comfortable_mock.assert_called_once_with(**arguments)

    assert "09:00" in answer
    assert mock_create.call_count == 2


# ==========================================
# TEST 3: COOLEST ROUTE FUNCTION
# ==========================================


def test_find_coolest_path_tool(monkeypatch):
    arguments = {
        "start": "Train Station",
        "destination": "University",
        "departure_time": "15:00",
        "user_type": "pedestrian",
    }

    expected_result = {
        "route": ["Train Station", "Park Street", "University"],
        "distance": "2.1 km",
        "demo_data": True,
    }

    route_mock = Mock(return_value=expected_result)

    monkeypatch.setitem(chatbot.available_functions, "find_coolest_path", route_mock)

    tool_call = fake_tool_call("find_coolest_path", arguments)

    mock_create = Mock(
        side_effect=[
            fake_response(FakeAssistantMessage(tool_calls=[tool_call])),
            fake_response(
                FakeAssistantMessage(content="Take the route via Park Street.")
            ),
        ]
    )

    monkeypatch.setattr(chatbot.client.chat.completions, "create", mock_create)

    answer = chatbot.chat(
        "Find the coolest walking route from Train Station " "to University at 3 pm."
    )

    route_mock.assert_called_once_with(**arguments)

    assert "Park Street" in answer
    assert mock_create.call_count == 2


# ==========================================
# TEST 4: URBAN INTERVENTIONS FUNCTION
# ==========================================


def test_suggest_interventions_tool(monkeypatch):
    arguments = {
        "area": "City Centre",
        "objective": "improve connectivity",
    }

    expected_result = {
        "area": "City Centre",
        "suggestions": [
            "Add street trees",
            "Create shaded pedestrian corridors",
        ],
        "demo_data": True,
    }

    intervention_mock = Mock(return_value=expected_result)

    monkeypatch.setitem(
        chatbot.available_functions, "suggest_interventions", intervention_mock
    )

    tool_call = fake_tool_call("suggest_interventions", arguments)

    mock_create = Mock(
        side_effect=[
            fake_response(FakeAssistantMessage(tool_calls=[tool_call])),
            fake_response(
                FakeAssistantMessage(
                    content="Consider adding street trees and shaded corridors."
                )
            ),
        ]
    )

    monkeypatch.setattr(chatbot.client.chat.completions, "create", mock_create)

    answer = chatbot.chat(
        "How can we improve pedestrian connectivity in the City Centre?"
    )

    intervention_mock.assert_called_once_with(**arguments)

    assert "street trees" in answer
    assert mock_create.call_count == 2


# ==========================================
# TEST 5: MISSING INFORMATION
# ==========================================


def test_chat_handles_missing_information(monkeypatch):
    clarification = "Where would you like to start and where would you like to go?"

    mock_create = Mock(
        return_value=fake_response(FakeAssistantMessage(content=clarification))
    )

    monkeypatch.setattr(chatbot.client.chat.completions, "create", mock_create)

    backend_mocks = {}

    for name in chatbot.available_functions:
        backend_mocks[name] = Mock()
        monkeypatch.setitem(chatbot.available_functions, name, backend_mocks[name])

    answer = chatbot.chat("Find me the coolest route.")

    assert answer == clarification

    for function_mock in backend_mocks.values():
        function_mock.assert_not_called()


# ==========================================
# TEST 6: CHECK TOOL ARGUMENTS
# ==========================================


def test_tool_receives_correct_arguments(monkeypatch):
    arguments = {
        "location": "University Park",
        "date": "tomorrow",
    }

    function_mock = Mock(return_value={"demo_data": True})

    monkeypatch.setitem(chatbot.available_functions, "comfortable_hours", function_mock)

    tool_call = fake_tool_call("comfortable_hours", arguments)

    mock_create = Mock(
        side_effect=[
            fake_response(FakeAssistantMessage(tool_calls=[tool_call])),
            fake_response(FakeAssistantMessage(content="Here are the results.")),
        ]
    )

    monkeypatch.setattr(chatbot.client.chat.completions, "create", mock_create)

    chatbot.chat("Check University Park for tomorrow.")

    function_mock.assert_called_once_with(
        location="University Park",
        date="tomorrow",
    )

import json
from datetime import datetime
from zoneinfo import ZoneInfo
import pytest
from backend.services.chat import ChatProviderError
from backend.tools import normalize_departure_time
from types import SimpleNamespace

from backend.services.chat import ShadePathChatbot


class FakeMessage:
    def __init__(self, content=None, tool_calls=None):
        self.content = content
        self.tool_calls = tool_calls

    def model_dump(self, exclude_none=True):
        result = {"role": "assistant", "content": self.content}
        if self.tool_calls:
            result["tool_calls"] = [
                {"id": call.id, "type": "function", "function": {
                    "name": call.function.name, "arguments": call.function.arguments
                }} for call in self.tool_calls
            ]
        return result


class FakeGroq:
    def __init__(self, *messages):
        self.messages = iter(messages)
        self.requests = []
        self.chat = SimpleNamespace(completions=self)

    def create(self, **request):
        import copy
        self.requests.append(copy.deepcopy(request))
        result = next(self.messages)
        if isinstance(result, Exception):
            raise result
        return SimpleNamespace(choices=[SimpleNamespace(message=result)])


def test_chat_returns_normal_response():
    client = FakeGroq(FakeMessage("ShadePath helps you find cooler routes."))
    assistant = ShadePathChatbot(client=client)
    assert assistant.chat("What can ShadePath do?", "session-one", "citizen") == (
        "ShadePath helps you find cooler routes."
    )






def tool_call(name, arguments):
    return SimpleNamespace(id="tool-one", function=SimpleNamespace(name=name, arguments=json.dumps(arguments)))


def test_conversations_continue_without_crossing_sessions_and_roles_can_change():
    transport = FakeGroq(*(FakeMessage(text) for text in ["One", "Two", "Three", "Four"]))
    service = ShadePathChatbot(transport)
    service.chat("My first question", "one", "citizen")
    service.chat("A different person", "two", "delivery_driver")
    service.chat("Remember my question", "one", "urban_planner")
    first_history = transport.requests[2]["messages"]
    assert [m["content"] for m in first_history if m["role"] == "user"] == ["My first question", "Remember my question"]
    assert "urban planner" in first_history[0]["content"]
    assert "CURRENT DATE AND TIME" in first_history[0]["content"]
    assert [m["content"] for m in transport.requests[1]["messages"] if m["role"] == "user"] == ["A different person"]
    service.chat("Continue driving", "two", "delivery_driver")
    assert "delivery driver" in transport.requests[3]["messages"][0]["content"]


def tool_result(name, arguments):
    transport = FakeGroq(
        FakeMessage(tool_calls=[tool_call(name, arguments)]),
        FakeMessage("These results are illustrative."),
    )
    assert ShadePathChatbot(transport).chat("Help me", "one") == "These results are illustrative."
    return json.loads(transport.requests[1]["messages"][-1]["content"])


def test_coolest_path_tool_compares_real_shortest_and_coolest_routes():
    result = tool_result("find_coolest_path", {
        "start_name": "Lo scugnizzo", "end_lon": 7.700322, "end_lat": 45.061260,
        "departure_time": "2026-07-08T15:00:00+02:00",
    })
    assert result["start"]["name"] == "Lo scugnizzo"
    assert result["thermal_raster"].startswith("UTCI_")
    shortest, coolest = result["shortest_route"], result["coolest_route"]
    assert set(coolest) == {"distance_m", "travel_time_min", "mean_utci_c"}
    assert coolest["mean_utci_c"] <= shortest["mean_utci_c"]
    assert shortest["distance_m"] <= coolest["distance_m"]
    assert "demo_data" not in result


def test_comfortable_hours_tool_returns_recorded_hours_to_the_model():
    result = tool_result("comfortable_hours", {
        "destination_name": "Lo scugnizzo", "date": "2026-07-08",
    })
    assert result["destination"] == "Lo scugnizzo"
    assert result["indicator"] == "fraction_below_38"
    assert result["number_of_hours_returned"] == len(result["hours"]) > 0


def test_interventions_tool_returns_ranked_candidates_to_the_model():
    result = tool_result("suggest_interventions", {"top_n": 3})
    assert result["candidate_count"] == len(result["candidates"]) == 3
    assert [candidate["rank"] for candidate in result["candidates"]] == sorted(
        candidate["rank"] for candidate in result["candidates"]
    )


@pytest.mark.parametrize("arguments", [
    {},
    {"destination_name": "unknown destination"},
    {"longitude": 181, "latitude": 45},
])
def test_invalid_comfortable_hours_arguments_are_reported_to_model(arguments):
    assert "error" in tool_result("comfortable_hours", arguments)


@pytest.mark.parametrize("arguments", [
    {},
    {"start_name": "Lo scugnizzo", "end_name": "Lo scugnizzo"},
    {"start_name": "no such place", "end_lon": 7.7, "end_lat": 45.06, "departure_time": "15:00"},
    {"end_lon": 7.7, "end_lat": 45.06, "departure_time": "15:00"},
    {"start_lon": 200, "start_lat": 45, "end_lon": 7.7, "end_lat": 45.06, "departure_time": "15:00"},
])
def test_invalid_coolest_path_arguments_are_reported_to_model(arguments):
    assert "error" in tool_result("find_coolest_path", arguments)


def test_relative_departure_time_keeps_timezone():
    reference = datetime(2026, 7, 8, 15, 0, tzinfo=ZoneInfo("Europe/Amsterdam"))
    assert normalize_departure_time("in 2 hours", reference) == "2026-07-08T17:00:00+02:00"


def test_provider_failure_does_not_poison_next_turn():
    transport = FakeGroq(RuntimeError("private provider error"), FakeMessage("Recovered."))
    service = ShadePathChatbot(transport)
    with pytest.raises(ChatProviderError):
        service.chat("Failed question", "one")
    assert service.chat("Retry question", "one") == "Recovered."
    assert [m["content"] for m in transport.requests[-1]["messages"] if m["role"] == "user"] == ["Retry question"]


def test_history_is_bounded_without_orphaned_tool_responses():
    transport = FakeGroq(*(FakeMessage("Answer") for _ in range(50)))
    service = ShadePathChatbot(transport)
    for i in range(50):
        service.chat(f"Question {i}", "one")
    history = transport.requests[-1]["messages"]
    assert len(history) <= 41
    assert history[0]["role"] == "system"
    assert history[1]["role"] == "user"
    assert history[-1]["content"] == "Question 49"

import json
from datetime import datetime
from zoneinfo import ZoneInfo
import pytest
from backend.services.chat import ChatProviderError
from backend.services import chat as chat_service
from backend.services.routing import build_graph, get_route_result, make_routing_graph
from backend.tools import normalize_departure_time
from pandas import DataFrame
from shapely.geometry import LineString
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


def test_step_by_step_route_keeps_ordered_street_steps_for_model(monkeypatch):
    roads = DataFrame(
        [
            {
                "edge_id": "edge-1",
                "name": "Corso Cairoli",
                "u_node": "A",
                "v_node": "B",
                "length_m": 30,
                "geometry": LineString([(0, 0), (30, 0)]),
                "start_x_utm": 0,
                "start_y_utm": 0,
                "end_x_utm": 30,
                "end_y_utm": 0,
                "oneway": "yes",
            },
            {
                "edge_id": "edge-2",
                "name": "Corso Cairoli",
                "u_node": "B",
                "v_node": "C",
                "length_m": 20,
                "geometry": LineString([(30, 0), (50, 0)]),
                "start_x_utm": 30,
                "start_y_utm": 0,
                "end_x_utm": 50,
                "end_y_utm": 0,
                "oneway": "yes",
            },
            {
                "edge_id": "edge-3",
                "name": "Via Po",
                "u_node": "C",
                "v_node": "D",
                "length_m": 45,
                "geometry": LineString([(50, 0), (50, 45)]),
                "start_x_utm": 50,
                "start_y_utm": 0,
                "end_x_utm": 50,
                "end_y_utm": 45,
                "oneway": "yes",
            },
        ]
    )
    graph = make_routing_graph(build_graph(roads))
    for _, _, edge in graph.edges(data=True):
        edge["pet_c"] = 25
    route = get_route_result(graph, ["A", "B", "C", "D"], 0, 0)
    route_result = {
        "origin": {"longitude": 7.69, "latitude": 45.06},
        "destination": {"longitude": 7.70, "latitude": 45.07},
        "departure_time": "2026-07-08T15:00:00+02:00",
        "routes": {"shortest": route, "coolest": route},
    }
    monkeypatch.setattr(
        chat_service, "find_coolest_path", lambda **kwargs: route_result
    )
    transport = FakeGroq(
        FakeMessage(
            tool_calls=[
                tool_call(
                    "find_coolest_path",
                    {
                        "start_lon": 7.69,
                        "start_lat": 45.06,
                        "end_lon": 7.70,
                        "end_lat": 45.07,
                        "departure_time": "2026-07-08T15:00:00+02:00",
                    },
                )
            ]
        ),
        FakeMessage("Follow Corso Cairoli, then Via Po."),
    )

    assert ShadePathChatbot(transport).chat(
        "Give me exact step-by-step directions", "one"
    )
    tool_payload = json.loads(transport.requests[1]["messages"][-1]["content"])

    assert tool_payload["routes"]["shortest"]["steps"] == [
        {
            "step": 1,
            "road_name": "Corso Cairoli",
            "distance_m": 50,
            "travel_time_min": 0.625,
        },
        {
            "step": 2,
            "road_name": "Via Po",
            "distance_m": 45,
            "travel_time_min": 0.5625,
        },
    ]
    assert (
        "list every returned step in order"
        in transport.requests[0]["messages"][0]["content"]
    )


def tool_call(name, arguments):
    return SimpleNamespace(
        id="tool-one",
        function=SimpleNamespace(name=name, arguments=json.dumps(arguments)),
    )


def test_conversations_continue_without_crossing_sessions_and_roles_can_change():
    transport = FakeGroq(
        *(FakeMessage(text) for text in ["One", "Two", "Three", "Four"])
    )
    service = ShadePathChatbot(transport)
    service.chat("My first question", "one", "citizen")
    service.chat("A different person", "two", "delivery_driver")
    service.chat("Remember my question", "one", "urban_planner")
    first_history = transport.requests[2]["messages"]
    assert [m["content"] for m in first_history if m["role"] == "user"] == [
        "My first question",
        "Remember my question",
    ]
    assert "urban planner" in first_history[0]["content"]
    assert "CURRENT DATE AND TIME" in first_history[0]["content"]
    assert [
        m["content"] for m in transport.requests[1]["messages"] if m["role"] == "user"
    ] == ["A different person"]
    service.chat("Continue driving", "two", "delivery_driver")
    assert "delivery driver" in transport.requests[3]["messages"][0]["content"]


@pytest.mark.parametrize(
    "name,arguments,field,context_field",
    [
        (
            "comfortable_hours",
            {"destination_name": "Lo scugnizzo", "date": "2026-07-08", "top_n": 2},
            "hours",
            "simulation_date",
        ),
        (
            "suggest_interventions",
            {"top_n": 2},
            "candidates",
            "simulation_time",
        ),
    ],
)
def test_source_tools_return_recorded_results_to_the_model(
    name, arguments, field, context_field
):
    transport = FakeGroq(
        FakeMessage(tool_calls=[tool_call(name, arguments)]),
        FakeMessage("Here are the recorded results."),
    )
    assert (
        ShadePathChatbot(transport).chat("Help me", "one")
        == "Here are the recorded results."
    )
    result = json.loads(transport.requests[1]["messages"][-1]["content"])
    assert result[field]
    assert result[context_field]
    assert "error" not in result


@pytest.mark.parametrize(
    "arguments,error",
    [
        ({}, "Provide either a destination name"),
        ({"destination_name": 123}, "destination_name must be a string"),
        (
            {"destination_name": "Lo scugnizzo", "unexpected": "x"},
            "Unsupported tool argument: unexpected",
        ),
    ],
)
def test_invalid_tool_arguments_are_reported_to_model(arguments, error):
    transport = FakeGroq(
        FakeMessage(tool_calls=[tool_call("comfortable_hours", arguments)]),
        FakeMessage("Please clarify."),
    )
    assert ShadePathChatbot(transport).chat("Help", "one") == "Please clarify."
    result = json.loads(transport.requests[1]["messages"][-1]["content"])
    assert error in result["error"]


def tool_result(name, arguments):
    transport = FakeGroq(
        FakeMessage(tool_calls=[tool_call(name, arguments)]),
        FakeMessage("Here are the recorded results."),
    )
    assert ShadePathChatbot(transport).chat("Help me", "one") == "Here are the recorded results."
    return json.loads(transport.requests[1]["messages"][-1]["content"])


def test_coolest_path_tool_compares_real_shortest_and_coolest_routes():
    result = tool_result("find_coolest_path", {
        "start_name": "Lo scugnizzo", "end_lon": 7.700322, "end_lat": 45.061260,
        "departure_time": "2026-07-08T15:00:00+02:00",
    })
    assert result["origin"]["name"] == "Lo scugnizzo"
    assert result["thermal_raster_used"] == "UTCI_20260708_1500.tif"
    shortest, coolest = result["routes"]["shortest"], result["routes"]["coolest"]
    assert "mean_pet_c" not in coolest and coolest["steps"]
    assert coolest["mean_utci_c"] <= shortest["mean_utci_c"]
    assert shortest["distance_m"] <= coolest["distance_m"]


def test_coolest_path_uses_the_requested_hour():
    result = tool_result("find_coolest_path", {
        "start_lon": 7.693038, "start_lat": 45.061286, "end_name": "Mamma mia",
        "departure_time": "2026-07-08T09:00:00+02:00",
    })
    assert result["thermal_raster_used"] == "UTCI_20260708_0900.tif"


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
    assert (
        normalize_departure_time("in 2 hours", reference) == "2026-07-08T17:00:00+02:00"
    )


def test_provider_failure_does_not_poison_next_turn():
    transport = FakeGroq(
        RuntimeError("private provider error"), FakeMessage("Recovered.")
    )
    service = ShadePathChatbot(transport)
    with pytest.raises(ChatProviderError):
        service.chat("Failed question", "one")
    assert service.chat("Retry question", "one") == "Recovered."
    assert [
        m["content"] for m in transport.requests[-1]["messages"] if m["role"] == "user"
    ] == ["Retry question"]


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

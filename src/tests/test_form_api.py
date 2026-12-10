"""Offline form endpoint: real data tools over HTTP, no language model."""
import pytest
from fastapi.testclient import TestClient

from backend.config import Settings
from backend.main import create_app


@pytest.fixture(scope="module")
def client():
    with TestClient(create_app(settings=Settings())) as test_client:
        yield test_client


def test_form_works_without_a_chat_key(client):
    response = client.post("/api/form", json={"task": "comfortable_hours", "destination_name": "Lo scugnizzo", "top_n": 3})
    assert response.status_code == 200
    body = response.json()
    assert body["success"] is True
    assert body["results"]["destination"] == "Lo scugnizzo"
    assert len(body["results"]["hours"]) == 3


def test_form_returns_shade_candidates_in_rank_order(client):
    body = client.post("/api/form", json={"task": "interventions", "top_n": 4}).json()
    assert [c["rank"] for c in body["results"]["candidates"]] == [1, 2, 3, 4]


def test_form_compares_routes_and_omits_internal_graph_detail(client):
    body = client.post("/api/form", json={
        "task": "coolest_route", "start_lon": 7.693038, "start_lat": 45.061286,
        "end_name": "Mamma mia", "departure_time": "2026-07-08T15:00:00+02:00",
    }).json()
    assert body["success"] is True, body
    routes = body["results"]["routes"]
    assert routes["coolest"]["mean_pet_c"] <= routes["shortest"]["mean_pet_c"]
    assert "edges" not in routes["coolest"] and "nodes" not in routes["coolest"]


@pytest.mark.parametrize("payload, message", [
    ({"task": "coolest_route", "departure_time": "15:00"}, "must be numbers"),
    ({"task": "comfortable_hours", "destination_name": "Atlantis"}, "Atlantis"),
    ({"task": "coolest_route", "start_name": "no such place", "end_name": "Mamma mia", "departure_time": "15:00"}, "No known place"),
])
def test_form_reports_task_errors(client, payload, message):
    body = client.post("/api/form", json=payload).json()
    assert body["success"] is False
    assert message in body["error"]


@pytest.mark.parametrize("payload", [
    {"task": "unknown"}, {"task": "coolest_route", "start_lon": "x"}, {"task": "interventions", "extra": 1},
])
def test_form_rejects_malformed_requests(client, payload):
    assert client.post("/api/form", json=payload).status_code == 422

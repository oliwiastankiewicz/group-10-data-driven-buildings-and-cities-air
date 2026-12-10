import json
from backend.services.analysis import DEFAULT_DATASET

from fastapi.testclient import TestClient
from backend.config import Settings
from backend.main import create_app


def test_before_uses_baseline_and_after_uses_selected_effects_with_illustrative_costs():
    params = {"interventions": "shade,trees,link,refuge"}
    with TestClient(create_app(settings=Settings())) as client:
        before = client.get("/api/analysis/interventions", params=params | {"comparison": "before"})
        after = client.get("/api/analysis/interventions", params=params | {"comparison": "after"})
    assert before.status_code == after.status_code == 200
    before, after = before.json(), after.json()
    assert before["state"]["air"] == 36.4
    assert before["state"]["accessibleNodes"] == 8
    assert after["state"]["air"] == 35.3
    assert after["state"]["accessibleNodes"] == 12
    assert before["estimated_cost_eur"] == after["estimated_cost_eur"] == 2140000
    assert len(after["catalogue"]) == 4
    assert after["baseline_air_profile"][15] == 36.4
    assert after["projected_air_profile"][15] == 35.3
    assert before["mods"]["sample"] == 0
    assert after["mods"]["sample"] < 0
    assert after["demo_data"] is True



def test_backend_fixture_controls_costs_catalogue_effects_and_cross_mode_state(tmp_path):
    data = json.loads(DEFAULT_DATASET.read_text())
    data["interventions"][0].update({"cost": "€100k", "title": "Fixture shade", "air": -2, "node": -3, "sample": -4})
    path = tmp_path / "city.json"
    path.write_text(json.dumps(data))
    params = {"interventions": "shade", "comparison": "after"}
    with TestClient(create_app(settings=Settings(), analysis_dataset=path)) as client:
        result = client.get("/api/analysis/interventions", params=params).json()
        for mode in ["thermal", "connectivity"]:
            other = client.get("/api/analysis/" + mode, params=params).json()
            assert other["state"] == result["state"]
            assert other["mods"] == result["mods"]
    assert result["estimated_cost_eur"] == 100000
    assert result["catalogue"][0]["title"] == "Fixture shade"
    assert result["catalogue"][0]["cost"] == "€100k"
    assert result["state"]["air"] == 34.4
    assert result["mods"]["sample"] == -4
    assert result["projected_air_profile"][15] == 34.4
    assert result["baseline_air_profile"][15] == 36.4


def test_no_selection_is_baseline_with_zero_estimate_and_invalid_queries_fail():
    with TestClient(create_app(settings=Settings())) as client:
        result = client.get("/api/analysis/interventions").json()
        for params in [{"interventions": "invented"}, {"comparison": "invented"}, {"hour": 25}]:
            assert client.get("/api/analysis/interventions", params=params).status_code == 422
    assert result["state"] == result["baseline"] == result["projected"]
    assert result["estimated_cost_eur"] == 0
    assert all(value == 0 for value in result["mods"].values())

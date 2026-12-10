import json
from copy import deepcopy
import pytest
from backend.services.analysis import DEFAULT_DATASET
from fastapi.testclient import TestClient
from backend.config import Settings
from backend.main import create_app


def test_thermal_endpoint_returns_consistent_illustrative_values():
    with TestClient(create_app(settings=Settings())) as client:
        response = client.get("/api/analysis/thermal", params={"scenario": "heatwave", "hour": 15, "threshold": 32})
    assert response.status_code == 200
    result = response.json()
    assert result["demo_data"] is True
    assert result["state"]["air"] == 36.4
    park = next(n for n in result["state"]["nodes"] if n["id"] == "n03")
    assert park["temp"] == 31.0
    assert park["usable"] is True
    assert result["series"][2]["values"][15] == park["temp"]




@pytest.mark.parametrize("params", [{"scenario": "missing"}, {"hour": -1}, {"hour": 25}, {"threshold": 100}, {"interventions": "invented"}])
def test_thermal_rejects_invalid_analysis_inputs(params):
    with TestClient(create_app(settings=Settings())) as client:
        assert client.get("/api/analysis/thermal", params=params).status_code == 422


def test_modified_backend_fixture_changes_current_values_and_profiles(tmp_path):
    data = deepcopy(json.loads(DEFAULT_DATASET.read_text()))
    data["scenarios"][0]["curve"] = [value + 2 for value in data["scenarios"][0]["curve"]]
    path = tmp_path / "modified-city.json"
    path.write_text(json.dumps(data))
    with TestClient(create_app(settings=Settings(), analysis_dataset=path)) as client:
        result = client.get("/api/analysis/thermal").json()
    assert result["state"]["air"] == 38.4
    assert result["air_profile"][15] == 38.4
    assert result["series"][2]["values"][15] == 33.0
    assert result["state"]["nodes"][2]["temp"] == 33.0
    assert result["state"]["nodes"][2]["usable"] is False


def test_comparison_and_fractional_hour_use_the_same_model():
    with TestClient(create_app(settings=Settings())) as client:
        before = client.get("/api/analysis/thermal", params={"interventions": "trees,refuge", "comparison": "before", "hour": 15.5}).json()
        after = client.get("/api/analysis/thermal", params={"interventions": "trees,refuge", "comparison": "after", "hour": 15.5}).json()
    assert before["state"]["air"] == 36.25
    assert after["state"]["air"] == pytest.approx(35.55)
    assert after["state"]["nodes"][2]["temp"] == pytest.approx(27.15)
    assert after["baseline"] == before["baseline"]
    assert after["projected"] == before["projected"]

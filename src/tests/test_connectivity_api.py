from fastapi.testclient import TestClient
from backend.config import Settings
from backend.main import create_app


def test_disconnected_usable_cooling_spaces_are_not_counted_as_reachable():
    with TestClient(create_app(settings=Settings())) as client:
        response = client.get("/api/analysis/connectivity")
    assert response.status_code == 200
    result = response.json()
    assert result["state"]["passableRoutes"] == 2
    assert result["state"]["nodes"][2]["usable"] is True
    assert result["reachable_nodes"] == 0
    assert result["reachable_node_ids"] == []
    assert round(result["connected_hours"], 1) == 8.8
    assert result["chain_profile"][15] == 0



def test_full_selection_connects_only_cooling_nodes_in_the_home_component():
    params = {"interventions": "shade,trees,link,refuge", "comparison": "after"}
    with TestClient(create_app(settings=Settings())) as client:
        result = client.get("/api/analysis/connectivity", params=params).json()
    assert result["state"]["passableRoutes"] == 5
    assert result["reachable_nodes"] == 5
    assert set(result["reachable_node_ids"]) == {"n01", "n03", "n04", "n05", "n11"}
    assert result["connected_hours"] == 15
    assert result["projected_connected_hours"] == 15
    assert round(result["baseline_connected_hours"], 1) == 8.8
    assert result["chain_profile"][15] == 1
    assert result["demo_data"] is True


def test_connectivity_parameters_are_validated_and_fractional_profiles_are_bounded():
    with TestClient(create_app(settings=Settings())) as client:
        for params in [{"scenario": "missing"}, {"hour": 25}, {"interventions": "invented"}]:
            assert client.get("/api/analysis/connectivity", params=params).status_code == 422
        result = client.get("/api/analysis/connectivity", params={"threshold": 30, "hour": 14.5}).json()
    assert 0 <= result["connected_hours"] <= 15
    assert len(result["chain_profile"]) == 24
    assert all(0 <= value <= 1 for value in result["chain_profile"])
    assert any(0 < value < 1 for value in result["chain_profile"])

"""Deterministic prototype calculations over the shared illustrative dataset."""
import json
from math import floor
from pathlib import Path

from ..schemas.analysis import ThermalResponse

DEFAULT_DATASET = Path(__file__).resolve().parents[3] / "data" / "demo-city.json"


def credit(temperature, threshold):
    return max(0, min(1, (threshold - temperature) / 1.5 + 0.5))


class AnalysisService:
    def __init__(self, dataset_path=None):
        self.data = json.loads(Path(dataset_path or DEFAULT_DATASET).read_text())

    def mods_for(self, active):
        return {
            key: sum(i[key] for i in self.data["interventions"] if i["id"] in active)
            for key in ["air", "route", "node", "sample"]
        }

    def derive(self, scenario_id, hour, threshold, mods=None):
        mods = mods or {}
        scenario = next(s for s in self.data["scenarios"] if s["id"] == scenario_id)
        index = max(0, min(23, floor(hour)))
        fraction = hour - index
        curve = scenario["curve"]
        baseline_air = curve[index] + (curve[index + 1] - curve[index]) * fraction
        air = baseline_air + mods.get("air", 0)
        nodes = []
        for spec in self.data["nodes"]:
            temperature = air + spec["shade"] + mods.get("node", 0)
            nodes.append({k: spec[k] for k in ["id", "name", "kind", "x", "z", "area"]} | {
                "temp": temperature, "usable": temperature <= threshold, "credit": credit(temperature, threshold)
            })
        routes = []
        for spec in self.data["routes"]:
            temperature = air + spec["exposure"] + mods.get("route", 0)
            routes.append({k: spec[k] for k in ["id", "name", "label", "from", "to", "path", "length"]} | {
                "temp": temperature, "passable": temperature <= threshold, "credit": credit(temperature, threshold)
            })
        samples = self.data["sampleOffsets"]
        usable_share = sum(air + s["off"] + mods.get("sample", 0) <= threshold for s in samples) / len(samples)
        return {
            "scenario": scenario, "hour": hour, "threshold": threshold, "air": air,
            "nodes": nodes, "routes": routes, "usableShare": usable_share,
            "accessibleNodes": sum(n["usable"] for n in nodes),
            "passableRoutes": sum(route["passable"] for route in routes),
            "barriers": sum(not route["passable"] for route in routes),
            "hottest": max(nodes, key=lambda node: node["temp"])
        }

    def thermal(self, scenario, hour, threshold, active, comparison):
        projected_mods = self.mods_for(active)
        mods = projected_mods if comparison == "after" else {}
        state = self.derive(scenario, hour, threshold, mods)
        series = [{
            "name": node["name"], "color": ["#c65b4b", "#378b75", "#367e9b"][i],
            "values": [t + node["shade"] + mods.get("air", 0) + mods.get("node", 0) for t in state["scenario"]["curve"]]
        } for i, node in enumerate(self.data["nodes"][:3])]
        return ThermalResponse.model_validate({
            "state": state,
            "baseline": self.derive(scenario, hour, threshold),
            "projected": self.derive(scenario, hour, threshold, projected_mods),
            "series": series,
            "air_profile": [t + mods.get("air", 0) for t in state["scenario"]["curve"]]
        })

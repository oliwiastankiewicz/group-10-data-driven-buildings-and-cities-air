"""Deterministic prototype calculations over the shared illustrative dataset."""
import json
import re
from math import floor
from pathlib import Path

from ..schemas.analysis import ConnectivityResponse, InterventionsResponse, ThermalResponse

DEFAULT_DATASET = Path(__file__).resolve().parents[3] / "data" / "demo-city.json"


def credit(temperature, threshold):
    return max(0, min(1, (threshold - temperature) / 1.5 + 0.5))


def air_at(curve, hour):
    index = max(0, min(23, floor(hour)))
    return curve[index] + (curve[index + 1] - curve[index]) * (hour - index)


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
        baseline_air = air_at(scenario["curve"], hour)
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

    def analysis(self, scenario, hour, threshold, active, comparison):
        projected_mods = self.mods_for(active)
        mods = projected_mods if comparison == "after" else {}
        state = self.derive(scenario, hour, threshold, mods)
        return {
            "mods": mods,
            "state": state,
            "baseline": self.derive(scenario, hour, threshold),
            "projected": self.derive(scenario, hour, threshold, projected_mods),
            "air_profile": [t + mods.get("air", 0) for t in state["scenario"]["curve"]]
        }

    def thermal(self, scenario, hour, threshold, active, comparison):
        result = self.analysis(scenario, hour, threshold, active, comparison)
        mods = self.mods_for(active) if comparison == "after" else {}
        result["series"] = [{
            "name": node["name"], "color": ["#c65b4b", "#378b75", "#367e9b"][i],
            "values": [t + node["shade"] + mods.get("air", 0) + mods.get("node", 0) for t in result["state"]["scenario"]["curve"]]
        } for i, node in enumerate(self.data["nodes"][:3])]
        return ThermalResponse.model_validate(result)

    def chain_credit(self, scenario, hour, threshold, mods=None):
        mods = mods or {}
        curve = next(s["curve"] for s in self.data["scenarios"] if s["id"] == scenario)
        air = air_at(curve, hour) + mods.get("air", 0)
        # Preserve the prototype's Home → Piazza → Park chain definition.
        return min(credit(air + route["exposure"] + mods.get("route", 0), threshold) for route in self.data["routes"][:2])

    def connected_hours(self, scenario, threshold, mods=None):
        return sum(self.chain_credit(scenario, 7 + quarter / 4, threshold, mods) * 0.25 for quarter in range(60))

    def connectivity(self, scenario, hour, threshold, active, comparison):
        result = self.analysis(scenario, hour, threshold, active, comparison)
        projected_mods = self.mods_for(active)
        mods = projected_mods if comparison == "after" else {}
        state = result["state"]
        reached = {"Home"}
        while True:
            previous = len(reached)
            for route in state["routes"]:
                if route["passable"]:
                    if route["from"] in reached:
                        reached.add(route["to"])
                    if route["to"] in reached:
                        reached.add(route["from"])
            if len(reached) == previous:
                break
        ids = [node["id"] for node in state["nodes"] if node["usable"] and node["id"] in reached]
        result.update({
            "connected_hours": self.connected_hours(scenario, threshold, mods),
            "baseline_connected_hours": self.connected_hours(scenario, threshold),
            "projected_connected_hours": self.connected_hours(scenario, threshold, projected_mods),
            "reachable_nodes": len(ids), "reachable_node_ids": ids,
            "chain_profile": [self.chain_credit(scenario, h, threshold, mods) for h in range(24)],
            "baseline_chain_profile": [self.chain_credit(scenario, h, threshold) for h in range(24)],
            "projected_chain_profile": [self.chain_credit(scenario, h, threshold, projected_mods) for h in range(24)]
        })
        return ConnectivityResponse.model_validate(result)


    def interventions(self, scenario, hour, threshold, active, comparison):
        result = self.connectivity(scenario, hour, threshold, active, comparison).model_dump(by_alias=True)
        projected_mods = self.mods_for(active)
        curve = result["baseline"]["scenario"]["curve"]
        total = 0
        for item in self.data["interventions"]:
            if item["id"] not in active:
                continue
            match = re.fullmatch(r"€(\d+(?:\.\d+)?)([kM]?)", item["cost"])
            if not match:
                raise ValueError("Invalid illustrative cost in the dataset")
            total += float(match[1]) * {"": 1, "k": 1000, "M": 1000000}[match[2]]
        result.update({
            "catalogue": self.data["interventions"], "estimated_cost_eur": total,
            "baseline_air_profile": curve,
            "projected_air_profile": [value + projected_mods.get("air", 0) for value in curve]
        })
        return InterventionsResponse.model_validate(result)

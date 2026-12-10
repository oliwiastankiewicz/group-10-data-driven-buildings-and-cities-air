"""Validated Thermal analysis boundary; independent of chat credentials."""
from typing import Annotated, Literal

from fastapi import APIRouter, HTTPException, Query, Request

from ..schemas.analysis import ConnectivityResponse, InterventionsResponse, ThermalResponse

router = APIRouter(prefix="/api/analysis")


def selected_interventions(request, selection):
    active = set(filter(None, selection.split(",")))
    known = {item["id"] for item in request.app.state.analysis.data["interventions"]}
    if not active <= known:
        raise HTTPException(status_code=422, detail="Unknown intervention selection.")
    return active


@router.get("/thermal", response_model=ThermalResponse)
def thermal(
    request: Request,
    scenario: Literal["heatwave", "typical", "breeze"] = "heatwave",
    hour: Annotated[float, Query(ge=0, le=24)] = 15,
    threshold: Annotated[float, Query(ge=26, le=36)] = 32,
    interventions: Annotated[str, Query(max_length=128)] = "",
    comparison: Literal["before", "after"] = "before",
):
    active = selected_interventions(request, interventions)
    return request.app.state.analysis.thermal(scenario, hour, threshold, active, comparison)


@router.get("/connectivity", response_model=ConnectivityResponse)
def connectivity(
    request: Request,
    scenario: Literal["heatwave", "typical", "breeze"] = "heatwave",
    hour: Annotated[float, Query(ge=0, le=24)] = 15,
    threshold: Annotated[float, Query(ge=26, le=36)] = 32,
    interventions: Annotated[str, Query(max_length=128)] = "",
    comparison: Literal["before", "after"] = "before",
):
    active = selected_interventions(request, interventions)
    return request.app.state.analysis.connectivity(scenario, hour, threshold, active, comparison)


@router.get("/interventions", response_model=InterventionsResponse)
def intervention_comparison(
    request: Request,
    scenario: Literal["heatwave", "typical", "breeze"] = "heatwave",
    hour: Annotated[float, Query(ge=0, le=24)] = 15,
    threshold: Annotated[float, Query(ge=26, le=36)] = 32,
    interventions: Annotated[str, Query(max_length=128)] = "",
    comparison: Literal["before", "after"] = "before",
):
    active = selected_interventions(request, interventions)
    return request.app.state.analysis.interventions(scenario, hour, threshold, active, comparison)

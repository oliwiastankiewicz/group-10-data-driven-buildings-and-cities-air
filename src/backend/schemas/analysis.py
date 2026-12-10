"""Typed analysis responses shared by HTTP routes and services."""
from typing import Literal
from pydantic import BaseModel, Field


class Scenario(BaseModel):
    id: str
    label: str
    sub: str
    date: str
    curve: list[float] = Field(min_length=25, max_length=25)


class Node(BaseModel):
    id: str
    name: str
    kind: str
    x: float
    z: float
    area: str
    temp: float
    usable: bool
    credit: float


class Route(BaseModel):
    id: str
    name: str
    label: str
    from_: str = Field(alias="from")
    to: str
    path: list[tuple[float, float]]
    length: float
    temp: float
    passable: bool
    credit: float


class AnalysisState(BaseModel):
    scenario: Scenario
    hour: float
    threshold: float
    air: float
    nodes: list[Node]
    routes: list[Route]
    usableShare: float
    accessibleNodes: int
    passableRoutes: int
    barriers: int
    hottest: Node


class ProfileSeries(BaseModel):
    name: str
    color: str
    values: list[float] = Field(min_length=25, max_length=25)


class MapModifiers(BaseModel):
    air: float = 0
    route: float = 0
    node: float = 0
    sample: float = 0


class AnalysisResponse(BaseModel):
    demo_data: Literal[True] = True
    source: str = "Open City deterministic sample data; no calibrated thermal-comfort model"
    mods: MapModifiers = Field(default_factory=MapModifiers)
    state: AnalysisState
    baseline: AnalysisState
    projected: AnalysisState
    air_profile: list[float] = Field(min_length=25, max_length=25)


class ThermalResponse(AnalysisResponse):
    series: list[ProfileSeries]


class ConnectivityResponse(AnalysisResponse):
    connected_hours: float = Field(ge=0, le=15)
    baseline_connected_hours: float = Field(ge=0, le=15)
    projected_connected_hours: float = Field(ge=0, le=15)
    reachable_nodes: int = Field(ge=0)
    reachable_node_ids: list[str]
    chain_profile: list[float] = Field(min_length=24, max_length=24)
    baseline_chain_profile: list[float] = Field(min_length=24, max_length=24)
    projected_chain_profile: list[float] = Field(min_length=24, max_length=24)


class InterventionOption(BaseModel):
    id: str
    title: str
    where: str
    tag: str
    cost: str
    effort: str


class InterventionsResponse(ConnectivityResponse):
    catalogue: list[InterventionOption]
    estimated_cost_eur: float = Field(ge=0)
    baseline_air_profile: list[float] = Field(min_length=25, max_length=25)
    projected_air_profile: list[float] = Field(min_length=25, max_length=25)

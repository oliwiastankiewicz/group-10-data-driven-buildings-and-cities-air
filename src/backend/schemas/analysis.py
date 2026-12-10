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


class ThermalResponse(BaseModel):
    demo_data: Literal[True] = True
    source: str = "Open City deterministic sample data; no calibrated thermal-comfort model"
    state: AnalysisState
    baseline: AnalysisState
    projected: AnalysisState
    series: list[ProfileSeries]
    air_profile: list[float] = Field(min_length=25, max_length=25)

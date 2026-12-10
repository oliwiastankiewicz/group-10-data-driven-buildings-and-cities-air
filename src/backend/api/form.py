"""Offline form boundary: the same real-data tools as chat, without the language model."""
from typing import Annotated, Any, Literal

from fastapi import APIRouter
from pydantic import BaseModel, ConfigDict, StringConstraints

from ..form_service import run_form_request
from ..services.places import json_safe

router = APIRouter(prefix="/api")

Text = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=200)]


class FormRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    task: Literal["comfortable_hours", "coolest_route", "destinations", "interventions"]
    destination_name: Text | None = None
    longitude: float | None = None
    latitude: float | None = None
    date: Text | None = None
    start_name: Text | None = None
    start_lon: float | None = None
    start_lat: float | None = None
    end_name: Text | None = None
    end_lon: float | None = None
    end_lat: float | None = None
    origin_name: Text | None = None
    origin_lon: float | None = None
    origin_lat: float | None = None
    category: Literal["restaurant", "grocery", "school"] | None = None
    departure_time: Text | None = None
    top_n: int | None = None


class FormResponse(BaseModel):
    success: bool
    task: str
    results: Any = None
    error: str | None = None


@router.post("/form", response_model=FormResponse)
def form(body: FormRequest):
    """Run one analysis task directly. Works without a Groq key."""
    result = run_form_request(body.model_dump(exclude_none=True))
    # Node/edge lists are internal routing detail; NaN is not valid JSON.
    return json_safe(result, drop_keys=frozenset({"nodes", "edges"}))

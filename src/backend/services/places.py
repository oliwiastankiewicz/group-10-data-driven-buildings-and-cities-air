"""Resolve named places from the destination dataset and make results JSON-safe."""

import math
from functools import lru_cache

import pandas as pd

from .routing import DESTINATIONS_FILE


@lru_cache(maxsize=1)
def _destinations() -> pd.DataFrame:
    frame = pd.read_csv(DESTINATIONS_FILE, usecols=["name", "category", "lon", "lat"])
    frame = frame.dropna(subset=["name", "lon", "lat"])
    frame["key"] = frame["name"].astype(str).str.strip().str.lower()
    return frame


def resolve_place(name: str) -> dict:
    """Return the coordinates of a destination named in destination.csv.

    An exact (case-insensitive) match wins; otherwise a single partial match
    is accepted. Ambiguous or unknown names raise ValueError so callers can
    ask the user instead of guessing coordinates.
    """
    key = str(name or "").strip().lower()
    if not key:
        raise ValueError("Please provide a place name.")

    frame = _destinations()
    matches = frame[frame["key"] == key]
    if matches.empty:
        matches = frame[frame["key"].str.contains(key, regex=False)]

    unique = matches.drop_duplicates(["key", "lon", "lat"])
    if unique.empty:
        raise ValueError(f"No known place matches '{name}'. Provide coordinates instead.")
    if len(unique) > 1:
        options = ", ".join(unique["name"].head(5))
        raise ValueError(f"'{name}' matches several places ({options}). Please be more specific.")

    row = unique.iloc[0]
    return {"name": str(row["name"]), "longitude": float(row["lon"]), "latitude": float(row["lat"])}


def summarize_route(route: dict) -> dict:
    """Keep what people need from a route; the thermal field is UTCI, not PET."""
    return {
        "distance_m": route["distance_m"],
        "travel_time_min": route["travel_time_min"],
        "mean_utci_c": route["mean_pet_c"],
    }


def json_safe(value, drop_keys=frozenset()):
    """Replace NaN/inf with None and drop bulky keys, recursively."""
    if isinstance(value, dict):
        return {k: json_safe(v, drop_keys) for k, v in value.items() if k not in drop_keys}
    if isinstance(value, (list, tuple)):
        return [json_safe(v, drop_keys) for v in value]
    if isinstance(value, float) and not math.isfinite(value):
        return None
    if hasattr(value, "item") and not isinstance(value, (str, bytes)):
        try:
            return json_safe(value.item(), drop_keys)
        except (TypeError, ValueError):
            return value
    return value

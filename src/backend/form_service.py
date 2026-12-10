"""Backend interface for the offline ShadePath form."""

from typing import Any

import networkx as nx

from .services.routing import find_destination_routes, find_coolest_path
from .services.places import resolve_place
from .services.urban_analysis import (
    comfortable_hours,
    suggest_interventions,
)

VALID_TASKS = {
    "comfortable_hours",
    "coolest_route",
    "destinations",
    "interventions",
}


def validate_coordinates(lon: Any, lat: Any, label: str):
    """Check that longitude and latitude are valid numbers."""

    try:
        lon = float(lon)
        lat = float(lat)
    except (TypeError, ValueError):
        raise ValueError(f"{label}: longitude and latitude must be numbers.")

    if not -180 <= lon <= 180:
        raise ValueError(f"{label}: longitude must be between -180 and 180.")

    if not -90 <= lat <= 90:
        raise ValueError(f"{label}: latitude must be between -90 and 90.")

    return lon, lat


def resolve_point(data: dict, prefix: str, label: str):
    """Use a named place when given, otherwise validated coordinates."""

    name = data.get(f"{prefix}_name")

    if name:
        place = resolve_place(name)
        return place["longitude"], place["latitude"]

    return validate_coordinates(
        data.get(f"{prefix}_lon"),
        data.get(f"{prefix}_lat"),
        label,
    )


def run_form_request(data: dict) -> dict:
    """
    Receive form inputs, call the relevant ShadePath function,
    and return results in a consistent format.
    """

    if not isinstance(data, dict):
        raise ValueError("The form request must be a dictionary.")

    task = str(data.get("task", "")).strip().lower()

    if task not in VALID_TASKS:
        raise ValueError(
            f"Unknown task: {task}. Available tasks: {sorted(VALID_TASKS)}"
        )

    user_type = data.get("user_type", "pedestrian")

    try:

        # --------------------------------------------------
        # 1. FIND COMFORTABLE OUTDOOR HOURS (Q1)
        # --------------------------------------------------
        if task == "comfortable_hours":

            destination_name = data.get("destination_name")
            lon = lat = None

            if not destination_name:
                lon, lat = validate_coordinates(
                    data.get("longitude"),
                    data.get("latitude"),
                    "Location",
                )

            date = data.get("date")
            top_n = int(data.get("top_n", 5))

            if not 1 <= top_n <= 24:
                raise ValueError("top_n must be between 1 and 24.")

            result = comfortable_hours(
                destination_name=destination_name,
                longitude=lon,
                latitude=lat,
                date=date,
                top_n=top_n,
            )

        # --------------------------------------------------
        # 2. FIND THE COOLEST ROUTE BETWEEN TWO POINTS
        # --------------------------------------------------
        elif task == "coolest_route":

            start_lon, start_lat = resolve_point(data, "start", "Starting point")
            end_lon, end_lat = resolve_point(data, "end", "Destination")

            departure_time = data.get("departure_time")

            if not departure_time:
                raise ValueError("Please provide a departure time.")

            result = find_coolest_path(
                start_lon=start_lon,
                start_lat=start_lat,
                end_lon=end_lon,
                end_lat=end_lat,
                departure_time=departure_time,
                user_type=user_type,
            )

        # --------------------------------------------------
        # 3. FIND NEARBY DESTINATIONS AND ROUTES
        # --------------------------------------------------
        elif task == "destinations":

            origin_lon, origin_lat = resolve_point(data, "origin", "Starting point")

            category = data.get("category", "restaurant")
            departure_time = data.get("departure_time")

            if not departure_time:
                raise ValueError("Please provide a departure time.")

            user_type = data.get("user_type", "pedestrian")
            top_n = int(data.get("top_n", 2))

            if not 1 <= top_n <= 20:
                raise ValueError("top_n must be between 1 and 20.")

            result = find_destination_routes(
                origin_lon=origin_lon,
                origin_lat=origin_lat,
                category=category,
                departure_time=departure_time,
                user_type=user_type,
                top_n=top_n,
            )

        # --------------------------------------------------
        # 4. SUGGEST URBAN DESIGN INTERVENTIONS (Q3)
        # --------------------------------------------------
        elif task == "interventions":

            objective = data.get(
                "objective",
                "improve outdoor thermal comfort",
            )

            top_n = int(data.get("top_n", 5))

            if not 1 <= top_n <= 20:
                raise ValueError("top_n must be between 1 and 20.")

            result = suggest_interventions(
                top_n=top_n,
                objective=objective,
            )

        return {
            "success": True,
            "task": task,
            "results": result,
        }

    except (
        ValueError,
        FileNotFoundError,
        NotImplementedError,
        nx.NetworkXNoPath,
    ) as error:

        return {
            "success": False,
            "task": task,
            "error": str(error),
        }

    except Exception as error:

        return {
            "success": False,
            "task": task,
            "error": f"An unexpected error occurred: {error}",
        }

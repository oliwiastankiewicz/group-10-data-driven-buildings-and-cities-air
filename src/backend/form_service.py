"""Backend interface for the offline ShadePath form."""

from typing import Any

from services.routing import find_destination_routes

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

    try:
        # --------------------------------------------------
        # 1. FIND COMFORTABLE OUTDOOR HOURS
        # --------------------------------------------------
        if task == "comfortable_hours":
            lon, lat = validate_coordinates(
                data.get("longitude"),
                data.get("latitude"),
                "Location",
            )

            date = data.get("date", "today")

            # TODO: Connect your comfortable_hours function.
            # Example:
            # result = comfortable_hours((lon, lat), date=date)

            raise NotImplementedError("comfortable_hours has not been connected yet.")

        # --------------------------------------------------
        # 2. FIND THE COOLEST ROUTE BETWEEN TWO POINTS
        # --------------------------------------------------
        elif task == "coolest_route":
            start_lon, start_lat = validate_coordinates(
                data.get("start_lon"),
                data.get("start_lat"),
                "Starting point",
            )

            end_lon, end_lat = validate_coordinates(
                data.get("end_lon"),
                data.get("end_lat"),
                "Destination",
            )

            departure_time = data.get("departure_time")
            if not departure_time:
                raise ValueError("Please provide a departure time.")

            user_type = data.get("user_type", "pedestrian")

            # TODO: Connect your public route function here.
            # It should accept the origin, destination,
            # departure time and user type.

            raise NotImplementedError(
                "The direct coolest-route function has not been connected yet."
            )

        # --------------------------------------------------
        # 3. FIND NEARBY DESTINATIONS AND ROUTES
        # --------------------------------------------------
        elif task == "destinations":
            origin_lon, origin_lat = validate_coordinates(
                data.get("origin_lon"),
                data.get("origin_lat"),
                "Starting point",
            )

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
        # 4. SUGGEST URBAN DESIGN INTERVENTIONS
        # --------------------------------------------------
        elif task == "interventions":
            area = data.get("area")
            objective = data.get(
                "objective",
                "improve connectivity",
            )

            if not area:
                raise ValueError("Please provide an area.")

            # TODO: Connect your suggest_interventions function.
            # Example:
            # result = suggest_interventions(area, objective)

            raise NotImplementedError(
                "suggest_interventions has not been connected yet."
            )

        return {
            "success": True,
            "task": task,
            "results": result,
        }

    except (ValueError, FileNotFoundError, NotImplementedError) as error:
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

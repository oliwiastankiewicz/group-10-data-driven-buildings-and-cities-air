# ==========================================
# DUMMY BACKEND FUNCTIONS FOR CHATBOT
# ==========================================


def comfortable_hours(location, date="today"):
    """
    Returns the most comfortable outdoor time windows.
    """

    return {
        "demo_data": True,
        "location": location,
        "date": date,
        "comfortable_periods": [
            {
                "start": "08:00",
                "end": "10:00",
                "comfort": "High",
                "temperature_c": 22,
                "shade_percentage": 75,
            },
            {
                "start": "17:00",
                "end": "19:00",
                "comfort": "High",
                "temperature_c": 24,
                "shade_percentage": 85,
            },
        ],
        "recommendation": (
            "Late afternoon is the most comfortable "
            "period based on the illustrative data."
        ),
    }


def find_coolest_path(start, destination, departure_time, user_type="pedestrian"):
    """
    Returns the coolest route between two locations.
    """

    return {
        "demo_data": True,
        "start": start,
        "destination": destination,
        "departure_time": departure_time,
        "user_type": user_type,
        "recommended_route": {
            "route_name": "Route B",
            "distance_m": 1200,
            "walking_time_min": 15,
            "shade_coverage_percentage": 88,
            "average_temperature_c": 26,
            "coordinates": [[51.440, 5.470], [51.441, 5.475], [51.445, 5.480]],
        },
        "alternative_route": {
            "route_name": "Route A",
            "distance_m": 900,
            "walking_time_min": 11,
            "shade_coverage_percentage": 45,
            "average_temperature_c": 30,
        },
        "recommendation": ("Route B is cooler but takes four minutes longer."),
    }


def suggest_interventions(area, objective="improve connectivity"):
    """
    Suggests possible urban interventions.
    """

    return {
        "demo_data": True,
        "area": area,
        "objective": objective,
        "suggestions": [
            {
                "intervention": "Plant street trees",
                "description": (
                    "Add trees along exposed pedestrian streets "
                    "to provide shade and improve thermal comfort."
                ),
                "expected_benefit": (
                    "Potentially increases shade coverage "
                    "and improves pedestrian comfort."
                ),
            },
            {
                "intervention": "Create shaded pedestrian corridors",
                "description": (
                    "Connect important destinations using "
                    "continuous shaded walking routes."
                ),
                "expected_benefit": (
                    "May improve pedestrian route continuity " "and outdoor comfort."
                ),
            },
            {
                "intervention": "Add green connections",
                "description": (
                    "Connect parks, public spaces and green areas "
                    "through pedestrian-friendly links."
                ),
                "expected_benefit": (
                    "May improve access to green spaces " "and pedestrian connectivity."
                ),
            },
        ],
    }

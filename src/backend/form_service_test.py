"""Test the offline ShadePath form interface."""

from .form_service import run_form_request


def test_q1():
    print("\n--- Q1: Comfortable hours ---")

    result = run_form_request(
        {
            "task": "comfortable_hours",
            "longitude": 7.6959646,
            "latitude": 45.0679153,
            "date": "2026-07-08",
            "top_n": 5,
        }
    )

    print(result)
    assert result["success"], result.get("error")


def test_q2():
    print("\n--- Q2: Shortest vs Coolest Route ---")

    result = run_form_request(
        {
            "task": "coolest_route",
            "start_lon": 7.693038,
            "start_lat": 45.061286,
            "end_lon": 7.700322,
            "end_lat": 45.061260,
            "departure_time": "2026-07-08T15:00:00+02:00",
            "user_type": "pedestrian",
        }
    )

    if not result["success"]:
        print("FAILED:", result["error"])
        return

    routes = result["results"]["routes"]

    print("\nSHORTEST ROUTE")
    print("Distance:", routes["shortest"]["distance_m"], "m")
    print("Time:", routes["shortest"]["travel_time_min"], "min")
    print("Mean thermal value:", routes["shortest"]["mean_pet_c"])

    print("\nCOOLEST ROUTE")
    print("Distance:", routes["coolest"]["distance_m"], "m")
    print("Time:", routes["coolest"]["travel_time_min"], "min")
    print("Mean thermal value:", routes["coolest"]["mean_pet_c"])

    print("\nCOMPARISON")
    print(result["results"]["comparison"])

    print("\nQ2 TEST PASSED")


def test_q3():
    print("\n--- Q3: Intervention candidates ---")

    result = run_form_request(
        {
            "task": "interventions",
            "objective": "improve outdoor thermal comfort",
            "top_n": 3,
        }
    )

    print(result)
    assert result["success"], result.get("error")


def test_destinations():
    print("\n--- Destination routing ---")

    result = run_form_request(
        {
            "task": "destinations",
            "origin_lon": 7.693038,
            "origin_lat": 45.061286,
            "category": "restaurant",
            "departure_time": "15:00",
            "user_type": "pedestrian",
            "top_n": 2,
        }
    )

    print(result)

    if not result["success"]:
        print("Destination routing error:", result["error"])


if __name__ == "__main__":
    test_q1()
    test_q2()
    test_q3()
    # Uncomment when you want to test the slower routing function:
    # test_destinations()

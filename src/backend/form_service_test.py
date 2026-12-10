from form_service import run_form_request

request = {
    "task": "destinations",
    "origin_lon": 7.693038,
    "origin_lat": 45.061286,
    "category": "restaurant",
    "departure_time": "15:00",
    "user_type": "pedestrian",
    "top_n": 2,
}

response = run_form_request(request)

if response["success"]:
    print(response["results"])
else:
    print("Error:", response["error"])

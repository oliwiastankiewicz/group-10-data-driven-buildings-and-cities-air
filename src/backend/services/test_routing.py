import pandas as pd
from pathlib import Path

from routing import find_destination_routes

# --------------------------------------------------
# 1. Locate project data
# --------------------------------------------------

BACKEND_DIR = Path(__file__).resolve().parents[1]

ROADS_FILE = BACKEND_DIR / "data" / "routes_axes_lines_topology_fixed.csv"

print("Road file:", ROADS_FILE)
print("File exists:", ROADS_FILE.exists())

if not ROADS_FILE.exists():
    raise FileNotFoundError(f"Road file not found: {ROADS_FILE}")


# --------------------------------------------------
# 2. Inspect road network
# --------------------------------------------------

roads = pd.read_csv(
    ROADS_FILE,
    dtype={
        "u_node": str,
        "v_node": str,
        "edge_id": str,
    },
)

print("\nROAD NETWORK SUMMARY")
print("--------------------")
print("Number of road segments:", len(roads))
print("Number of unique start nodes:", roads["u_node"].nunique())
print("Number of unique end nodes:", roads["v_node"].nunique())

# Check for duplicate node IDs with inconsistent coordinates.
node_coordinates = {}

for _, row in roads.iterrows():

    for node_col, x_col, y_col in [
        ("u_node", "start_x_utm", "start_y_utm"),
        ("v_node", "end_x_utm", "end_y_utm"),
    ]:

        node = str(row[node_col])
        coords = (float(row[x_col]), float(row[y_col]))

        if node in node_coordinates:

            old_coords = node_coordinates[node]

            distance = (
                (coords[0] - old_coords[0]) ** 2 + (coords[1] - old_coords[1]) ** 2
            ) ** 0.5

            if distance > 1:
                print(f"WARNING: Node {node} differs by " f"{distance:.2f} metres.")

        else:
            node_coordinates[node] = coords

print("\nNode coordinate inspection complete.")


# --------------------------------------------------
# 3. Run routing test
# --------------------------------------------------

results = find_destination_routes(
    origin_lon=7.693038,
    origin_lat=45.061286,
    category="restaurant",
    departure_time="15:00",
    user_type="pedestrian",
    top_n=3,
)


# --------------------------------------------------
# 4. Display results
# --------------------------------------------------

if not results:
    print("\nNo destinations or routes found.")

else:

    for i, result in enumerate(results, start=1):

        print(f"\n{'=' * 45}")
        print(f"DESTINATION {i}")
        print("=" * 45)

        print("Name:", result["destination"]["name"])

        print("\nCOOLEST ROUTE")
        print("Distance:", result["coolest_route"]["distance_m"], "m")
        print("Travel time:", result["coolest_route"]["travel_time_min"], "min")
        print("Mean PET:", result["coolest_route"]["mean_pet_c"], "°C")

        print("\nBALANCED ROUTE")
        print("Distance:", result["balanced_route"]["distance_m"], "m")
        print("Travel time:", result["balanced_route"]["travel_time_min"], "min")
        print("Mean PET:", result["balanced_route"]["mean_pet_c"], "°C")

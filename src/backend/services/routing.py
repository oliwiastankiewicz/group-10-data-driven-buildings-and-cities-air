from pathlib import Path
from datetime import datetime
import math
import re
import time

import numpy as np
import pandas as pd
import networkx as nx
import rasterio

from pyproj import Transformer
from shapely import wkt
from shapely.geometry import LineString
from shapely.ops import transform as transform_geometry

from .destination_search import find_destinations

# ==================================================
# 1. CONFIGURATION
# ==================================================

PROJECT_DIR = Path(__file__).resolve().parents[1]

ROADS_FILE = PROJECT_DIR / "data" / "routes_axes_lines_topology_fixed.csv"
DESTINATIONS_FILE = PROJECT_DIR / "data" / "destination.csv"
PET_FOLDER = PROJECT_DIR / "data" / "pet"

UTM_CRS = "EPSG:32632"

# Walking speed: 80 metres per minute = 4.8 km/h
WALKING_SPEED_M_PER_MIN = 80

# Sample PET every 5 metres along each road
SAMPLE_INTERVAL_M = 5

# Maximum allowed detour for the coolest route
MAX_DETOUR_FACTOR = 1.5

# Number of candidate paths considered
MAX_CANDIDATE_PATHS = 300

# Balanced route: importance of thermal exposure
BALANCE_WEIGHT = 1.0

# Provisional PET thresholds in degrees Celsius.
# Confirm these with your microclimate teammate.
PET_COMFORTABLE_C = 26.0
PET_HOT_C = 40.0

# Maximum acceptable distance from a location to a network node
MAX_SNAP_DISTANCE_M = 150


# Coordinate transformations
WGS84_TO_UTM = Transformer.from_crs("EPSG:4326", UTM_CRS, always_xy=True)

UTM_TO_WGS84 = Transformer.from_crs(UTM_CRS, "EPSG:4326", always_xy=True)


# ==================================================
# 2. LOAD DATA
# ==================================================


def load_data():

    roads = pd.read_csv(
        ROADS_FILE,
        dtype={"edge_id": str, "u_node": str, "v_node": str, "osm_way_id": str},
    )

    destinations = pd.read_csv(DESTINATIONS_FILE)

    required_road_columns = [
        "edge_id",
        "u_node",
        "v_node",
        "length_m",
        "geometry",
        "start_x_utm",
        "start_y_utm",
        "end_x_utm",
        "end_y_utm",
        "oneway",
    ]

    missing = [col for col in required_road_columns if col not in roads.columns]

    if missing:
        raise ValueError(f"Missing road columns: {missing}")

    required_destination_columns = ["category", "name", "lon", "lat"]

    missing = [
        col for col in required_destination_columns if col not in destinations.columns
    ]

    if missing:
        raise ValueError(f"Missing destination columns: {missing}")

    # Parse road WKT geometries
    roads["geometry"] = roads["geometry"].apply(
        lambda value: (
            wkt.loads(value) if isinstance(value, str) and value.strip() else None
        )
    )

    return roads, destinations


# ==================================================
# 3. BUILD ROAD GRAPH
# ==================================================


def build_graph(roads, user_type="pedestrian"):

    graph = nx.MultiDiGraph()

    roads = roads.copy()

    roads["length_m"] = pd.to_numeric(
        roads["length_m"],
        errors="coerce",
    )

    roads = roads[
        (roads["u_node"] != roads["v_node"]) & (roads["length_m"] > 0.5)
    ].copy()

    # Check whether each node ID has consistent coordinates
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
                    print(
                        f"\nCONFLICTING NODE: {node}"
                        f"\nPrevious coordinates: {old_coords}"
                        f"\nNew coordinates:      {coords}"
                        f"\nDifference:           {distance:.2f} metres"
                    )
            else:
                node_coordinates[node] = coords

    for _, road in roads.iterrows():

        if pd.isna(road["u_node"]) or pd.isna(road["v_node"]):
            continue

        u = str(road["u_node"])
        v = str(road["v_node"])

        length = pd.to_numeric(road["length_m"], errors="coerce")

        if pd.isna(length) or length <= 0:
            continue

        geometry = road["geometry"]

        if geometry is None or geometry.is_empty:
            continue

        road_name = "" if pd.isna(road.get("name")) else str(road["name"]).strip()

        start = (float(road["start_x_utm"]), float(road["start_y_utm"]))

        end = (float(road["end_x_utm"]), float(road["end_y_utm"]))

        # A node ID should have consistent coordinates.
        for node, coords in [(u, start), (v, end)]:

            if node in graph:

                existing = (graph.nodes[node]["x"], graph.nodes[node]["y"])

                if math.dist(existing, coords) > 1.0:
                    raise ValueError(f"Node {node} has inconsistent coordinates.")

            else:

                graph.add_node(node, x=coords[0], y=coords[1])

        travel_time = length / WALKING_SPEED_M_PER_MIN

        attributes = {
            "edge_id": str(road["edge_id"]),
            "road_name": road_name,
            "length_m": float(length),
            "travel_time_min": travel_time,
            "geometry": geometry,
            "from_node": u,
            "to_node": v,
            "pet_c": None,
            "discomfort": None,
        }

        # Pedestrians can normally walk in both directions.
        # Vehicle routing needs separate access and one-way rules.
        if user_type == "pedestrian":

            graph.add_edge(u, v, **attributes)
            graph.add_edge(v, u, **attributes)

        else:

            oneway = str(road["oneway"]).strip().lower()

            if oneway in ["yes", "true", "1"]:
                graph.add_edge(u, v, **attributes)

            elif oneway == "-1":
                graph.add_edge(v, u, **attributes)

            else:
                graph.add_edge(u, v, **attributes)
                graph.add_edge(v, u, **attributes)

    if graph.number_of_edges() == 0:
        raise ValueError("The road graph is empty.")

    return graph


# ==================================================
# 4. FIND THE TIFF FOR A DEPARTURE TIME
# ==================================================


def parse_departure_time(departure_time):

    if isinstance(departure_time, datetime):
        return departure_time

    try:
        return datetime.fromisoformat(departure_time)

    except (ValueError, TypeError):

        try:
            return datetime.strptime(departure_time, "%H:%M")

        except (ValueError, TypeError):
            raise ValueError(
                "Use an ISO datetime or HH:MM time, "
                "for example 2026-12-10T15:00:00+01:00 "
                "or 15:00."
            )


def find_pet_raster(departure_time):

    requested_time = parse_departure_time(departure_time)

    requested_minutes = requested_time.hour * 60 + requested_time.minute

    raster_files = list(PET_FOLDER.glob("*.tif"))
    raster_files += list(PET_FOLDER.glob("*.tiff"))

    if not raster_files:
        raise FileNotFoundError(f"No TIFF files found in {PET_FOLDER}")

    available = []

    for file in raster_files:

        match = re.search(r"(\d{4})(?=\.tiff?$)", file.name, re.IGNORECASE)

        if not match:
            continue

        time_string = match.group(1)

        hour = int(time_string[:2])
        minute = int(time_string[2:])

        if hour > 23 or minute > 59:
            continue

        file_minutes = hour * 60 + minute

        difference = abs(requested_minutes - file_minutes)

        # Account for the transition across midnight
        difference = min(difference, 1440 - difference)

        available.append((difference, file))

    if not available:
        raise ValueError("No TIFF filenames ending in HHMM were found.")

    available.sort(key=lambda item: item[0])

    return available[0][1]


# ==================================================
# 5. SAMPLE PET ALONG A ROAD SEGMENT
# ==================================================


def sample_pet_on_line(geometry, raster, interval_m=SAMPLE_INTERVAL_M):
    """
    Sample raster values along a road LineString.

    The input geometry is assumed to be EPSG:4326.
    The raster can have a different CRS.
    """

    if geometry.geom_type != "LineString":
        raise ValueError("Expected a LineString road geometry.")

    # Convert the road to UTM so that sampling intervals
    # are measured in metres.
    line_utm = transform_geometry(WGS84_TO_UTM.transform, geometry)

    if line_utm.length <= 0:
        return None

    # Generate points along the line
    distances = list(np.arange(0, line_utm.length, interval_m))

    distances.append(line_utm.length)

    points_utm = [line_utm.interpolate(distance) for distance in distances]

    # Transform sample points to the raster CRS
    if raster.crs is None:
        raise ValueError("The PET raster has no CRS defined.")

    utm_to_raster = Transformer.from_crs(UTM_CRS, raster.crs, always_xy=True)

    coordinates = [utm_to_raster.transform(point.x, point.y) for point in points_utm]

    # Read raster values
    samples = list(raster.sample(coordinates, indexes=1, masked=True))

    values = []

    for sample in samples:

        value = sample[0]

        if np.ma.is_masked(value):
            continue

        value = float(value)

        if not np.isfinite(value):
            continue

        values.append(value)

    if not values:
        return None

    return float(np.mean(values))


# ==================================================
# 6. ADD PET VALUES TO GRAPH EDGES
# ==================================================


def add_pet_to_graph(graph, raster_path):

    with rasterio.open(raster_path) as raster:

        pet_cache = {}

        for u, v, key, data in graph.edges(keys=True, data=True):

            edge_id = data["edge_id"]

            if edge_id not in pet_cache:

                pet_cache[edge_id] = sample_pet_on_line(data["geometry"], raster)

            pet = pet_cache[edge_id]

            # Missing raster data is treated conservatively
            if pet is None:
                pet = PET_HOT_C

            data["pet_c"] = pet

            # Convert PET into a 0-1 discomfort score
            discomfort = (pet - PET_COMFORTABLE_C) / (PET_HOT_C - PET_COMFORTABLE_C)

            data["discomfort"] = float(np.clip(discomfort, 0, 1))

    return graph


# ==================================================
# 7. CONVERT MULTIGRAPH TO ROUTING GRAPH
# ==================================================


def make_routing_graph(graph):

    routing_graph = nx.DiGraph()

    routing_graph.add_nodes_from(graph.nodes(data=True))

    # Keep the best edge between each directed node pair.
    for u, v, key, data in graph.edges(keys=True, data=True):

        if not routing_graph.has_edge(u, v):

            routing_graph.add_edge(u, v, **data)

        else:

            current = routing_graph[u][v]

            if data["travel_time_min"] < current["travel_time_min"]:

                routing_graph[u][v].update(data)

    return routing_graph


# ==================================================
# 8. FIND NEAREST NETWORK NODE
# ==================================================


def nearest_node(graph, lon, lat):

    x, y = WGS84_TO_UTM.transform(lon, lat)

    closest_node = None
    minimum_distance = float("inf")

    for node, data in graph.nodes(data=True):

        distance = math.hypot(data["x"] - x, data["y"] - y)

        if distance < minimum_distance:

            minimum_distance = distance
            closest_node = node

    if closest_node is None:
        raise ValueError("No network nodes available.")

    if minimum_distance > MAX_SNAP_DISTANCE_M:
        raise ValueError(
            f"Location is {minimum_distance:.1f} m " "from the nearest road node."
        )

    return closest_node, minimum_distance


# ==================================================
# 9. ROUTE STATISTICS
# ==================================================


def get_route_result(graph, path, origin_snap_m, destination_snap_m):

    total_distance = 0.0
    total_time = 0.0
    pet_distance_sum = 0.0

    route_coordinates = []
    route_edges = []

    for u, v in zip(path[:-1], path[1:]):

        edge = graph[u][v]

        length = edge["length_m"]
        travel_time = edge["travel_time_min"]
        pet = edge["pet_c"]

        total_distance += length
        total_time += travel_time
        pet_distance_sum += length * pet

        geometry = edge["geometry"]

        coordinates = list(geometry.coords)

        # Reverse geometry when traversing the original
        # edge in the opposite direction.
        if u != edge["from_node"] or v != edge["to_node"]:
            coordinates.reverse()

        if route_coordinates:
            coordinates = coordinates[1:]

        route_coordinates.extend(coordinates)

        route_edges.append(
            {
                "edge_id": edge["edge_id"],
                "road_name": edge.get("road_name", ""),
                "length_m": length,
                "travel_time_min": travel_time,
                "pet_c": pet,
            }
        )

    if total_distance <= 0:
        raise ValueError("Route has zero length.")

    mean_pet = pet_distance_sum / total_distance

    route_geometry = LineString(route_coordinates)

    return {
        "distance_m": round(total_distance, 2),
        "travel_time_min": round(total_time, 2),
        "mean_pet_c": round(mean_pet, 2),
        "origin_snap_m": round(origin_snap_m, 2),
        "destination_snap_m": round(destination_snap_m, 2),
        "nodes": path,
        "edges": route_edges,
        "geometry": route_geometry.wkt,
    }


# ==================================================
# 10. ROUTE A: COOLEST ROUTE
# ==================================================


def find_coolest_route(
    graph,
    origin_node,
    destination_node,
    origin_snap_m=0,
    destination_snap_m=0,
    detour_factor=MAX_DETOUR_FACTOR,
):

    if not nx.has_path(graph, origin_node, destination_node):
        raise nx.NetworkXNoPath("No route connects the selected locations.")

    shortest_time = nx.shortest_path_length(
        graph, origin_node, destination_node, weight="travel_time_min"
    )

    # Generate candidate paths ordered by travel time
    candidates = nx.shortest_simple_paths(
        graph, origin_node, destination_node, weight="travel_time_min"
    )

    best_path = None
    best_pet = float("inf")

    for index, path in enumerate(candidates):

        if index >= MAX_CANDIDATE_PATHS:
            break

        route = get_route_result(graph, path, origin_snap_m, destination_snap_m)

        # Exclude routes with excessive detours
        if route["travel_time_min"] > (shortest_time * detour_factor):
            continue

        # Select the route with the lowest mean PET
        if route["mean_pet_c"] < best_pet:

            best_pet = route["mean_pet_c"]
            best_path = path

    if best_path is None:
        raise nx.NetworkXNoPath("No candidate route satisfies the detour limit.")

    return get_route_result(graph, best_path, origin_snap_m, destination_snap_m)


# ==================================================
# 11. MAIN FUNCTION: FIND SHORTEST AND COOLEST ROUTES
# ==================================================


def find_coolest_path(
    start_lon,
    start_lat,
    end_lon,
    end_lat,
    departure_time,
    user_type="pedestrian",
):
    """
    Calculate two alternative routes between the same locations:

    1. Shortest route: minimises walking travel time.
    2. Coolest route: minimises mean thermal exposure,
       subject to the maximum detour factor.

    Both routes use the same road network and departure-time raster.
    """

    import time

    total_start = time.perf_counter()

    def report(stage, start):
        elapsed = time.perf_counter() - start
        print(f"[TIMING] {stage}: {elapsed:.2f} seconds")

    # --------------------------------------------------
    # 1. Load road data
    # --------------------------------------------------

    step_start = time.perf_counter()

    roads, _ = load_data()

    report("Load road data", step_start)

    # --------------------------------------------------
    # 2. Build graph
    # --------------------------------------------------

    step_start = time.perf_counter()

    graph = build_graph(roads, user_type=user_type)

    report("Build graph", step_start)

    # --------------------------------------------------
    # 3. Select departure-time raster
    # --------------------------------------------------

    step_start = time.perf_counter()

    raster_path = find_pet_raster(departure_time)

    report("Select thermal raster", step_start)

    print(f"[INFO] Thermal raster: {raster_path.name}")

    # --------------------------------------------------
    # 4. Sample thermal values along road segments
    # --------------------------------------------------

    step_start = time.perf_counter()

    graph = add_pet_to_graph(graph, raster_path)

    report("Sample thermal raster", step_start)

    # --------------------------------------------------
    # 5. Prepare routing graph
    # --------------------------------------------------

    step_start = time.perf_counter()

    graph = make_routing_graph(graph)

    report("Prepare routing graph", step_start)

    # --------------------------------------------------
    # 6. Snap origin and destination to road nodes
    # --------------------------------------------------

    step_start = time.perf_counter()

    origin_node, origin_snap = nearest_node(
        graph,
        float(start_lon),
        float(start_lat),
    )

    destination_node, destination_snap = nearest_node(
        graph,
        float(end_lon),
        float(end_lat),
    )

    report("Find nearest road nodes", step_start)

    # --------------------------------------------------
    # 7. Check connectivity
    # --------------------------------------------------

    if not nx.has_path(graph, origin_node, destination_node):
        raise nx.NetworkXNoPath("No route connects the selected locations.")

    # --------------------------------------------------
    # 8. Calculate shortest route
    # --------------------------------------------------

    step_start = time.perf_counter()

    shortest_path = nx.shortest_path(
        graph,
        origin_node,
        destination_node,
        weight="travel_time_min",
    )

    shortest_route = get_route_result(
        graph,
        shortest_path,
        origin_snap,
        destination_snap,
    )

    report("Calculate shortest route", step_start)

    # --------------------------------------------------
    # 9. Calculate coolest route
    # --------------------------------------------------

    step_start = time.perf_counter()

    coolest_route = find_coolest_route(
        graph,
        origin_node,
        destination_node,
        origin_snap,
        destination_snap,
    )

    report("Calculate coolest route", step_start)

    # --------------------------------------------------
    # 10. Compare alternatives
    # --------------------------------------------------

    distance_difference = coolest_route["distance_m"] - shortest_route["distance_m"]

    time_difference = (
        coolest_route["travel_time_min"] - shortest_route["travel_time_min"]
    )

    thermal_difference = coolest_route["mean_pet_c"] - shortest_route["mean_pet_c"]

    result = {
        "origin": {
            "longitude": float(start_lon),
            "latitude": float(start_lat),
            "snap_distance_m": round(origin_snap, 2),
        },
        "destination": {
            "longitude": float(end_lon),
            "latitude": float(end_lat),
            "snap_distance_m": round(destination_snap, 2),
        },
        "departure_time": str(departure_time),
        "user_type": user_type,
        "thermal_raster_used": raster_path.name,
        "routes": {
            "shortest": shortest_route,
            "coolest": coolest_route,
        },
        "comparison": {
            "additional_distance_m": round(distance_difference, 2),
            "additional_travel_time_min": round(time_difference, 2),
            "thermal_difference_c": round(thermal_difference, 2),
        },
    }

    print(f"[TIMING] TOTAL Q2: " f"{time.perf_counter() - total_start:.2f} seconds")

    return result


# ==================================================
# 11. ROUTE B: BALANCED TIME AND PET
# ==================================================


def find_balanced_route(
    graph, origin_node, destination_node, origin_snap_m=0, destination_snap_m=0
):

    # Lower PET means lower thermal discomfort.
    # Travel time is still included in the cost.
    for u, v, data in graph.edges(data=True):

        travel_time = data["travel_time_min"]
        discomfort = data["discomfort"]

        data["balanced_cost"] = travel_time * (1 + BALANCE_WEIGHT * discomfort)

    path = nx.shortest_path(
        graph, origin_node, destination_node, weight="balanced_cost"
    )

    return get_route_result(graph, path, origin_snap_m, destination_snap_m)


# ==================================================
# 12. MAIN FUNCTION: FIND DESTINATION ROUTES
# ==================================================


def find_destination_routes(
    origin_lon, origin_lat, category, departure_time, user_type="pedestrian", top_n=2
):
    """
    Search for destinations of a category and calculate
    coolest and balanced routes to each selected destination.

    Prints timing information to identify performance bottlenecks.
    """

    total_start = time.perf_counter()

    def report(stage, start):
        elapsed = time.perf_counter() - start
        print(f"[TIMING] {stage}: {elapsed:.2f} seconds")

    # --------------------------------------------------
    # 1. Load data
    # --------------------------------------------------

    step_start = time.perf_counter()

    roads, destinations = load_data()

    report("Load data", step_start)

    # --------------------------------------------------
    # 2. Find matching destinations
    # --------------------------------------------------

    step_start = time.perf_counter()

    selected_destinations = find_destinations(destinations, category)

    if selected_destinations.empty:
        print(f"No destinations found for category: {category}")
        return []

    # Limit the number of destinations for testing.
    # Remove this limit later when performance is optimized.
    selected_destinations = selected_destinations.head(max(top_n * 5, top_n))

    report("Find destinations", step_start)

    print(
        f"[INFO] Testing {len(selected_destinations)} "
        f"destinations in category '{category}'"
    )

    # --------------------------------------------------
    # 3. Build graph
    # --------------------------------------------------

    step_start = time.perf_counter()

    graph = build_graph(roads, user_type=user_type)

    report("Build graph", step_start)

    print(
        f"[INFO] Graph contains {graph.number_of_nodes()} nodes "
        f"and {graph.number_of_edges()} edges"
    )

    # --------------------------------------------------
    # 4. Select PET raster
    # --------------------------------------------------

    step_start = time.perf_counter()

    raster_path = find_pet_raster(departure_time)

    report("Find PET raster", step_start)

    print(f"[INFO] PET raster: {raster_path.name}")

    # --------------------------------------------------
    # 5. Sample PET along roads
    # --------------------------------------------------

    step_start = time.perf_counter()

    graph = add_pet_to_graph(graph, raster_path)

    report("PET sampling", step_start)

    # --------------------------------------------------
    # 6. Prepare routing graph
    # --------------------------------------------------

    step_start = time.perf_counter()

    graph = make_routing_graph(graph)

    report("Build routing graph", step_start)

    print(
        f"[INFO] Routing graph contains {graph.number_of_nodes()} nodes "
        f"and {graph.number_of_edges()} edges"
    )

    # --------------------------------------------------
    # 7. Find origin node
    # --------------------------------------------------

    step_start = time.perf_counter()

    origin_node, origin_snap = nearest_node(graph, origin_lon, origin_lat)

    report("Find origin node", step_start)

    print(f"[INFO] Origin snap distance: {origin_snap:.2f} metres")

    # --------------------------------------------------
    # 8. Calculate routes
    # --------------------------------------------------

    results = []

    for i, (_, destination) in enumerate(selected_destinations.iterrows(), start=1):

        destination_start = time.perf_counter()

        try:

            destination_node, destination_snap = nearest_node(
                graph, float(destination["lon"]), float(destination["lat"])
            )

            coolest = find_coolest_route(
                graph, origin_node, destination_node, origin_snap, destination_snap
            )

            balanced = find_balanced_route(
                graph, origin_node, destination_node, origin_snap, destination_snap
            )

            results.append(
                {
                    "destination": {
                        "name": destination.get("name"),
                        "category": destination.get("category"),
                        "subcategory": destination.get("subcategory"),
                        "address": destination.get("address"),
                        "lon": float(destination["lon"]),
                        "lat": float(destination["lat"]),
                    },
                    "coolest_route": coolest,
                    "balanced_route": balanced,
                    "pet_raster_used": raster_path.name,
                }
            )

        except nx.NetworkXNoPath:
            print(
                f"[WARNING] No route to destination {i}: " f"{destination.get('name')}"
            )

        except ValueError as error:
            print(f"[WARNING] Skipping destination {i}: {error}")

        if i % 5 == 0 or i == len(selected_destinations):
            print(
                f"[PROGRESS] Processed {i}/"
                f"{len(selected_destinations)} destinations"
                f" | Last destination: "
                f"{time.perf_counter() - destination_start:.2f}s"
            )

    # --------------------------------------------------
    # 9. Rank destinations
    # --------------------------------------------------

    step_start = time.perf_counter()

    results.sort(key=lambda item: item["balanced_route"]["travel_time_min"])

    results = results[:top_n]

    report("Sort results", step_start)

    print(f"\n[TIMING] TOTAL: " f"{time.perf_counter() - total_start:.2f} seconds")

    print(f"[INFO] Successfully calculated {len(results)} destinations")

    return results

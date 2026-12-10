from pathlib import Path

import pandas as pd
from shapely import wkt
from shapely.geometry import LineString
from pyproj import Transformer
from scipy.spatial import cKDTree

# --------------------------------------------------
# 1. FILE PATHS
# --------------------------------------------------

SCRIPT_DIR = Path(__file__).resolve().parent
BACKEND_DIR = SCRIPT_DIR.parent
DATA_DIR = BACKEND_DIR / "data"

INPUT_FILE = DATA_DIR / "routes_axes_lines.csv"
OUTPUT_FILE = DATA_DIR / "routes_axes_lines_topology_fixed.csv"

# Endpoints closer than this distance are treated as
# the same network node.
SNAP_TOLERANCE_M = 0.5


# --------------------------------------------------
# 2. COORDINATE TRANSFORMERS
# --------------------------------------------------

to_utm = Transformer.from_crs("EPSG:4326", "EPSG:32632", always_xy=True)

to_wgs84 = Transformer.from_crs("EPSG:32632", "EPSG:4326", always_xy=True)


# --------------------------------------------------
# 3. LOAD ROADS
# --------------------------------------------------

roads = pd.read_csv(
    INPUT_FILE,
    dtype={
        "edge_id": str,
        "u_node": str,
        "v_node": str,
    },
)

print("Loaded roads:", len(roads))


# --------------------------------------------------
# 4. EXTRACT ALL ENDPOINTS
# --------------------------------------------------

geometries = []

# Each endpoint record contains its road row and role.
endpoints = []

for row_index, row in roads.iterrows():

    geom = wkt.loads(row["geometry"])

    if geom.geom_type != "LineString":
        raise ValueError(
            f"Edge {row['edge_id']} is not a LineString: " f"{geom.geom_type}"
        )

    if len(geom.coords) < 2:
        raise ValueError(f"Edge {row['edge_id']} has too few coordinates.")

    geometries.append(geom)

    for role, coordinate in [
        ("start", geom.coords[0]),
        ("end", geom.coords[-1]),
    ]:
        x, y = to_utm.transform(coordinate[0], coordinate[1])

        endpoints.append(
            {
                "row_index": row_index,
                "role": role,
                "x": x,
                "y": y,
            }
        )


# --------------------------------------------------
# 5. CLUSTER NEARBY ENDPOINTS
# --------------------------------------------------

coordinates = [(point["x"], point["y"]) for point in endpoints]

tree = cKDTree(coordinates)

# Every pair within the snapping tolerance is joined.
pairs = tree.query_pairs(SNAP_TOLERANCE_M)


# Union-find: merge connected endpoint groups.
parent = list(range(len(endpoints)))


def find(x):
    while parent[x] != x:
        parent[x] = parent[parent[x]]
        x = parent[x]
    return x


def union(a, b):
    root_a = find(a)
    root_b = find(b)

    if root_a != root_b:
        parent[root_b] = root_a


for a, b in pairs:
    union(a, b)


clusters = {}

for i in range(len(endpoints)):
    root = find(i)
    clusters.setdefault(root, []).append(i)


# --------------------------------------------------
# 6. CREATE NEW NODE IDS AND REPRESENTATIVE COORDS
# --------------------------------------------------

endpoint_info = {}

for node_number, members in enumerate(clusters.values()):

    node_id = f"N{node_number:07d}"

    # Representative coordinate of this endpoint group.
    mean_x = sum(endpoints[i]["x"] for i in members) / len(members)
    mean_y = sum(endpoints[i]["y"] for i in members) / len(members)

    for i in members:
        endpoint_info[i] = {
            "node_id": node_id,
            "x": mean_x,
            "y": mean_y,
        }


# --------------------------------------------------
# 7. UPDATE ROAD GEOMETRIES AND NODE COLUMNS
# --------------------------------------------------

new_geometries = []
new_u_nodes = []
new_v_nodes = []

new_start_x = []
new_start_y = []
new_end_x = []
new_end_y = []

for row_index, geom in enumerate(geometries):

    start_index = 2 * row_index
    end_index = start_index + 1

    start_info = endpoint_info[start_index]
    end_info = endpoint_info[end_index]

    # Convert the representative UTM coordinates back
    # to WGS84 for the road geometry.
    start_lon, start_lat = to_wgs84.transform(start_info["x"], start_info["y"])

    end_lon, end_lat = to_wgs84.transform(end_info["x"], end_info["y"])

    # Keep intermediate geometry coordinates unchanged.
    coords = list(geom.coords)

    coords[0] = (start_lon, start_lat)
    coords[-1] = (end_lon, end_lat)

    updated_geom = LineString(coords)

    new_geometries.append(updated_geom.wkt)

    new_u_nodes.append(start_info["node_id"])
    new_v_nodes.append(end_info["node_id"])

    new_start_x.append(start_info["x"])
    new_start_y.append(start_info["y"])
    new_end_x.append(end_info["x"])
    new_end_y.append(end_info["y"])


roads["u_node"] = new_u_nodes
roads["v_node"] = new_v_nodes

roads["start_x_utm"] = new_start_x
roads["start_y_utm"] = new_start_y
roads["end_x_utm"] = new_end_x
roads["end_y_utm"] = new_end_y

roads["geometry"] = new_geometries


# --------------------------------------------------
# 8. SAVE THE NEW NETWORK
# --------------------------------------------------

roads.to_csv(OUTPUT_FILE, index=False)

print("\nFinished rebuilding road nodes.")
print("Original road segments:", len(roads))
print("New network nodes:", len(clusters))
print("Output:", OUTPUT_FILE)

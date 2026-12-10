from pathlib import Path
import pandas as pd
from shapely import wkt
from pyproj import Transformer

# Find the CSV in likely project data folders.
script_dir = Path(__file__).resolve().parent

candidates = [
    script_dir.parent / "data" / "routes_axes_lines.csv",
    script_dir.parent.parent / "data" / "routes_axes_lines.csv",
    script_dir.parent.parent.parent / "data" / "routes_axes_lines.csv",
    script_dir.parent.parent.parent.parent / "data" / "routes_axes_lines.csv",
]

csv_path = next((p for p in candidates if p.exists()), None)

if csv_path is None:
    print("Could not find routes_axes_lines.csv.")
    print("Current script folder:", script_dir)
    print("Checked:")
    for path in candidates:
        print(" ", path)
    raise FileNotFoundError("Place the CSV in one of the listed data folders.")

print("Reading:", csv_path)

roads = pd.read_csv(csv_path, dtype={"u_node": str, "v_node": str, "edge_id": str})

# Transform geometry coordinates from WGS84 to UTM zone 32N.
transformer = Transformer.from_crs("EPSG:4326", "EPSG:32632", always_xy=True)

node_id = "2025436788"

for _, row in roads.iterrows():
    for node_col, x_col, y_col, endpoint in [
        ("u_node", "start_x_utm", "start_y_utm", "start"),
        ("v_node", "end_x_utm", "end_y_utm", "end"),
    ]:
        if str(row[node_col]) != node_id:
            continue

        geom = wkt.loads(row["geometry"])
        actual_endpoint = geom.coords[0] if endpoint == "start" else geom.coords[-1]
        actual_utm = transformer.transform(*actual_endpoint)

        stored_utm = (float(row[x_col]), float(row[y_col]))

        difference = (
            (actual_utm[0] - stored_utm[0]) ** 2 + (actual_utm[1] - stored_utm[1]) ** 2
        ) ** 0.5

        print("\nEdge:", row["edge_id"])
        print("Endpoint role:", endpoint)
        print("Node ID:", node_id)
        print("Stored UTM:", stored_utm)
        print("Geometry endpoint UTM:", actual_utm)
        print(f"Difference: {difference:.2f} metres")

"""CSV-based urban climate analysis for ShadePath Q1 and Q3."""

from pathlib import Path

import pandas as pd

BACKEND_DIR = Path(__file__).resolve().parents[1]
DATA_DIR = BACKEND_DIR / "data"

Q1_FILE = DATA_DIR / "Q1_destination_hourly.csv"
Q3_FILE = DATA_DIR / "Q3_shade_candidates_1500_38C.csv"


def load_csv(path: Path) -> pd.DataFrame:
    """Load a CSV and check that it exists."""
    if not path.exists():
        raise FileNotFoundError(f"Data file not found: {path}")

    return pd.read_csv(path)


def comfortable_hours(
    destination_name: str | None = None,
    longitude: float | None = None,
    latitude: float | None = None,
    date: str | None = None,
    top_n: int = 5,
) -> dict:
    """
    Find the most favourable recorded hours for a destination.

    Uses fraction_below_38 as the indicator:
    a higher fraction means a larger share of the valid area
    was below the dataset's 38°C threshold.

    This is not a universal thermal-comfort classification.
    """

    df = load_csv(Q1_FILE)

    required = {
        "name",
        "lon",
        "lat",
        "start_time",
        "end_time",
        "valid_area_m2",
        "valid_fraction",
        "fraction_below_38",
        "thermal_state",
    }

    missing = required - set(df.columns)
    if missing:
        raise ValueError(f"Q1 CSV is missing columns: {sorted(missing)}")

    if not destination_name and (longitude is None or latitude is None):
        raise ValueError(
            "Provide either a destination name or both longitude and latitude."
        )

    df["lon"] = pd.to_numeric(df["lon"], errors="coerce")
    df["lat"] = pd.to_numeric(df["lat"], errors="coerce")
    df["fraction_below_38"] = pd.to_numeric(df["fraction_below_38"], errors="coerce")
    df["valid_fraction"] = pd.to_numeric(df["valid_fraction"], errors="coerce")
    df["valid_area_m2"] = pd.to_numeric(df["valid_area_m2"], errors="coerce")

    df["start_time"] = pd.to_datetime(
        df["start_time"], errors="coerce", utc=True
    ).dt.tz_convert("Europe/Rome")

    df["end_time"] = pd.to_datetime(
        df["end_time"], errors="coerce", utc=True
    ).dt.tz_convert("Europe/Rome")

    df = df.dropna(subset=["start_time", "fraction_below_38", "name"])

    # Select a destination by name or by nearest coordinates.
    if destination_name:
        matches = df[
            df["name"]
            .fillna("")
            .str.contains(destination_name, case=False, regex=False)
        ].copy()

        if matches.empty:
            raise ValueError(f"No destination matching '{destination_name}' was found.")

        # If several destinations match, select the closest name match.
        exact = matches[matches["name"].str.casefold() == destination_name.casefold()]
        if not exact.empty:
            matches = exact

    else:
        longitude = float(longitude)
        latitude = float(latitude)

        if not -180 <= longitude <= 180:
            raise ValueError("Longitude must be between -180 and 180.")
        if not -90 <= latitude <= 90:
            raise ValueError("Latitude must be between -90 and 90.")

        df = df.dropna(subset=["lon", "lat"])
        if df.empty:
            raise ValueError("Q1 contains no valid destination coordinates.")

        # Approximate nearest-destination distance in degrees.
        df["_distance"] = (
            (df["lon"] - longitude) ** 2 + (df["lat"] - latitude) ** 2
        ) ** 0.5

        nearest_index = df["_distance"].idxmin()
        nearest = df.loc[nearest_index]

        # Select all hourly records for that destination.
        matches = df[df["dest_id"] == nearest["dest_id"]].copy()

    if date:
        requested_date = pd.to_datetime(date).date()
        matches = matches[matches["start_time"].dt.date == requested_date]

        if matches.empty:
            raise ValueError(f"No hourly records found for {requested_date}.")

    matches = matches.sort_values(
        "fraction_below_38",
        ascending=False,
    ).head(top_n)

    results = []

    for _, row in matches.iterrows():
        results.append(
            {
                "destination": row["name"],
                "start_time": row["start_time"].isoformat(),
                "end_time": (
                    row["end_time"].isoformat() if pd.notna(row["end_time"]) else None
                ),
                "fraction_below_38": float(row["fraction_below_38"]),
                "valid_fraction": (
                    float(row["valid_fraction"])
                    if pd.notna(row["valid_fraction"])
                    else None
                ),
                "valid_area_m2": (
                    float(row["valid_area_m2"])
                    if pd.notna(row["valid_area_m2"])
                    else None
                ),
                "thermal_state": row["thermal_state"],
                "longitude": float(row["lon"]),
                "latitude": float(row["lat"]),
            }
        )

    return {
        "destination": matches.iloc[0]["name"],
        "simulation_date": matches.iloc[0]["start_time"].date().isoformat(),
        "indicator": "fraction_below_38",
        "indicator_explanation": (
            "Share of valid destination area below the dataset's 38°C threshold. "
            "Higher values indicate a larger share below that threshold."
        ),
        "number_of_hours_returned": len(results),
        "hours": results,
    }


def suggest_interventions(
    top_n: int = 6,
    objective: str = "improve outdoor thermal comfort",
) -> dict:
    """
    Retrieve ranked shade-intervention candidate locations from Q3.

    The CSV identifies candidate hot-sun segments. It does not
    simulate the impact of a proposed intervention.
    """

    df = load_csv(Q3_FILE)

    required = {
        "chain_id",
        "state",
        "length_m",
        "nearest_m",
        "direct_max_m",
        "needs_fill",
        "rank",
        "mid_lon",
        "mid_lat",
        "local_time",
        "line_wkt_4326",
    }

    missing = required - set(df.columns)
    if missing:
        raise ValueError(f"Q3 CSV is missing columns: {sorted(missing)}")

    if not 1 <= int(top_n) <= 20:
        raise ValueError("top_n must be between 1 and 20.")

    for column in ["rank", "length_m", "mid_lon", "mid_lat"]:
        df[column] = pd.to_numeric(df[column], errors="coerce")

    df = df.dropna(subset=["rank", "length_m", "mid_lon", "mid_lat"])

    df = df.sort_values("rank").head(int(top_n))

    candidates = []

    for _, row in df.iterrows():
        candidates.append(
            {
                "chain_id": int(row["chain_id"]),
                "rank": int(row["rank"]),
                "state": row["state"],
                "length_m": float(row["length_m"]),
                "nearest_m": row["nearest_m"],
                "direct_max_m": row["direct_max_m"],
                "needs_fill": row["needs_fill"],
                "longitude": float(row["mid_lon"]),
                "latitude": float(row["mid_lat"]),
                "local_time": row["local_time"],
                "geometry": row["line_wkt_4326"],
            }
        )

    return {
        "objective": objective,
        "simulation_time": (str(df.iloc[0]["local_time"]) if not df.empty else None),
        "candidate_count": len(candidates),
        "candidates": candidates,
        "interpretation": (
            "These are ranked hot-sun shade opportunity segments. "
            "They identify potential locations for interventions such "
            "as trees or shade structures. The dataset does not establish "
            "the impact of installing those interventions."
        ),
    }

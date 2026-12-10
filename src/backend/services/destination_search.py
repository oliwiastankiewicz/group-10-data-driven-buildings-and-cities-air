import pandas as pd

CATEGORY_ALIASES = {
    "restaurant": ["restaurant", "restaurants", "eat", "dining"],
    "grocery": [
        "grocery",
        "groceries",
        "grocery store",
        "supermarket",
        "food shop",
        "convenience store",
    ],
    "school": ["school", "schools"],
}


def normalize_category(category: str) -> str:
    """
    Convert the user's category wording into
    one of the categories in destinations.csv.
    """

    category = category.strip().lower()

    for standard_category, aliases in CATEGORY_ALIASES.items():

        if category == standard_category:
            return standard_category

        if category in aliases:
            return standard_category

    raise ValueError(
        f"Unsupported destination category: {category}. "
        f"Available categories: {list(CATEGORY_ALIASES.keys())}"
    )


def find_destinations(destinations: pd.DataFrame, category: str) -> pd.DataFrame:
    """
    Return all destinations matching a category.
    """

    category = normalize_category(category)

    results = destinations[
        destinations["category"].fillna("").str.strip().str.lower() == category
    ].copy()

    results = results.dropna(subset=["lon", "lat"])

    results["lon"] = pd.to_numeric(results["lon"], errors="coerce")

    results["lat"] = pd.to_numeric(results["lat"], errors="coerce")

    results = results.dropna(subset=["lon", "lat"])

    return results.reset_index(drop=True)

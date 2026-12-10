from .urban_analysis import (
    comfortable_hours,
    suggest_interventions,
)

if __name__ == "__main__":

    print("\n--- Q1: COMFORTABLE HOURS ---")

    q1 = comfortable_hours(
        destination_name="Lo scugnizzo",
        date="2026-07-08",
        top_n=5,
    )

    print(q1)

    print("\n--- Q3: INTERVENTION CANDIDATES ---")

    q3 = suggest_interventions(
        top_n=5,
        objective="improve outdoor thermal comfort",
    )

    print(q3)

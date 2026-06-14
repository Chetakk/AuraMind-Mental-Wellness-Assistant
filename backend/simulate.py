"""
AuraMind — Risk Scenario Simulator
Usage:
  python simulate.py moderate
  python simulate.py high
  python simulate.py low
"""

import sys
import requests

BASE_URL = "http://localhost:8000"

STUDENT = {
    "student_id":   "11111111-1111-1111-1111-111111111111",
    "student_name": "Chetak",
}

SCENARIOS = {
    "low": {
        "steps_per_day":       9000,
        "screen_time_night":   15,
        "sleep_hours":         7.5,
        "location_diversity":  0.8,
        "mood_score":          4,
    },
    "moderate": {
        "steps_per_day":       3000,
        "screen_time_night":   90,
        "sleep_hours":         5.5,
        "location_diversity":  0.3,
        "mood_score":          2,
    },
    "high": {
        "steps_per_day":       500,
        "screen_time_night":   210,
        "sleep_hours":         3.5,
        "location_diversity":  0.05,
        "mood_score":          1,
    },
}

def run(scenario: str):
    if scenario not in SCENARIOS:
        print(f"Unknown scenario '{scenario}'. Choose: low / moderate / high")
        sys.exit(1)

    payload = {**STUDENT, **SCENARIOS[scenario]}
    print(f"\nSending {scenario.upper()} risk scenario...")
    print(f"Payload: {SCENARIOS[scenario]}\n")

    res = requests.post(f"{BASE_URL}/sensor-data", json=payload, timeout=15)
    res.raise_for_status()
    data = res.json()

    print(f"Risk Level : {data['risk_level'].upper()}")
    print(f"Risk Score : {data['risk_score']}")
    print(f"Action     : {data['action']}")
    print(f"Message    : {data['message'] or '(generating in background...)'}")
    print(f"Timestamp  : {data['timestamp']}")


if __name__ == "__main__":
    scenario = sys.argv[1] if len(sys.argv) > 1 else "moderate"
    run(scenario)

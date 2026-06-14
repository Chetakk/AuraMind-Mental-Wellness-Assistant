"""
AuraMind — Synthetic Dataset Generator
Generates 1500 rows of simulated student behavioral data for training the risk model.

Features:
  - steps_per_day        : daily step count (0–15000)
  - screen_time_night    : minutes of screen use after 10pm (0–300)
  - sleep_hours          : hours of sleep per night (3–9)
  - location_diversity   : unique places visited score (0.0–1.0)
  - mood_score           : emoji mood picker result (1–5)

Label:
  - risk_level           : 0=healthy, 1=moderate, 2=high
"""

import numpy as np
import pandas as pd
import os

SEED = 42
N = 1500
rng = np.random.default_rng(SEED)

def generate_healthy(n):
    return pd.DataFrame({
        "steps_per_day":       rng.integers(5000, 15000, n),
        "screen_time_night":   rng.integers(0, 60, n),
        "sleep_hours":         rng.uniform(6.5, 9.0, n).round(1),
        "location_diversity":  rng.uniform(0.5, 1.0, n).round(2),
        "mood_score":          rng.integers(3, 6, n),
        "risk_level":          0,
    })

def generate_moderate(n):
    return pd.DataFrame({
        "steps_per_day":       rng.integers(2000, 6000, n),
        "screen_time_night":   rng.integers(60, 150, n),
        "sleep_hours":         rng.uniform(4.5, 6.5, n).round(1),
        "location_diversity":  rng.uniform(0.2, 0.55, n).round(2),
        "mood_score":          rng.integers(2, 4, n),
        "risk_level":          1,
    })

def generate_high_risk(n):
    return pd.DataFrame({
        "steps_per_day":       rng.integers(0, 2500, n),
        "screen_time_night":   rng.integers(120, 300, n),
        "sleep_hours":         rng.uniform(3.0, 5.0, n).round(1),
        "location_diversity":  rng.uniform(0.0, 0.25, n).round(2),
        "mood_score":          rng.integers(1, 3, n),
        "risk_level":          2,
    })

# Generate balanced classes (500 each)
df = pd.concat([
    generate_healthy(500),
    generate_moderate(500),
    generate_high_risk(500),
], ignore_index=True)

# Shuffle
df = df.sample(frac=1, random_state=SEED).reset_index(drop=True)

# Add small noise to make it realistic
df["steps_per_day"] = (df["steps_per_day"] + rng.integers(-200, 200, len(df))).clip(0, 15000)
df["screen_time_night"] = (df["screen_time_night"] + rng.integers(-10, 10, len(df))).clip(0, 300)

# Save
out_dir = os.path.dirname(__file__)
out_path = os.path.join(out_dir, "student_data.csv")
df.to_csv(out_path, index=False)

print(f"Dataset saved to: {out_path}")
print(f"Total rows: {len(df)}")
print(f"\nClass distribution:")
print(df["risk_level"].value_counts().rename({0: "Healthy", 1: "Moderate", 2: "High Risk"}))
print(f"\nSample rows:")
print(df.head(5).to_string())

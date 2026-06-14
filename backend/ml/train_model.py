import os
import pickle
import pandas as pd
from xgboost import XGBClassifier
from sklearn.model_selection import train_test_split
from sklearn.metrics import classification_report, accuracy_score
from sklearn.preprocessing import LabelEncoder

# ── Load Data ──────────────────────────────────────────────────────────────────
data_path = os.path.join(os.path.dirname(__file__), "student_data.csv")

if not os.path.exists(data_path):
    print("ERROR: student_data.csv not found.")
    print("Run generate_data.py first:  python backend/ml/generate_data.py")
    exit(1)

df = pd.read_csv(data_path)
print(f"Loaded {len(df)} rows from {data_path}")

# ── Features & Label ──────────────────────────────────────────────────────────
FEATURES = ["steps_per_day", "screen_time_night", "sleep_hours", "location_diversity", "mood_score"]
LABEL = "risk_level"

X = df[FEATURES]
y = df[LABEL]  # 0=healthy, 1=moderate, 2=high

# ── Train / Test Split ────────────────────────────────────────────────────────
X_train, X_test, y_train, y_test = train_test_split(
    X, y, test_size=0.2, random_state=42, stratify=y
)

# ── Train XGBoost ─────────────────────────────────────────────────────────────
model = XGBClassifier(
    n_estimators=100,
    max_depth=4,
    learning_rate=0.1,
    use_label_encoder=False,
    eval_metric="mlogloss",
    random_state=42,
)
model.fit(X_train, y_train)

# ── Evaluate ──────────────────────────────────────────────────────────────────
y_pred = model.predict(X_test)
acc = accuracy_score(y_test, y_pred)

print(f"\nAccuracy: {acc * 100:.1f}%")
print("\nClassification Report:")
print(classification_report(
    y_test, y_pred,
    target_names=["Healthy", "Moderate", "High Risk"]
))

# ── Save Model ────────────────────────────────────────────────────────────────
model_path = os.path.join(os.path.dirname(__file__), "model.pkl")
with open(model_path, "wb") as f:
    pickle.dump({"model": model, "features": FEATURES}, f)

print(f"Model saved to: {model_path}")
print("\nDone! You can now start the backend: uvicorn backend.main:app --reload")


# ── Quick Prediction Helper (for testing) ─────────────────────────────────────
def predict_risk(steps, screen_night, sleep, location_diversity, mood):
    """
    Quick test — predict risk for a single student data point.
    Returns: dict with risk_level (0/1/2) and risk_score (probability of high risk)
    """
    with open(model_path, "rb") as f:
        saved = pickle.load(f)

    m = saved["model"]
    feats = saved["features"]
    row = pd.DataFrame([[steps, screen_night, sleep, location_diversity, mood]], columns=feats)

    risk_level = int(m.predict(row)[0])
    proba = m.predict_proba(row)[0]
    risk_score = round(float(proba[2]), 3)  # probability of "High Risk"

    label_map = {0: "low", 1: "moderate", 2: "high"}
    return {
        "risk_level": label_map[risk_level],
        "risk_score": risk_score,
        "probabilities": {
            "healthy": round(float(proba[0]), 3),
            "moderate": round(float(proba[1]), 3),
            "high": round(float(proba[2]), 3),
        }
    }


if __name__ == "__main__":
    # Demo prediction after training
    print("\n--- Demo Prediction (High Risk Student) ---")
    result = predict_risk(steps=800, screen_night=200, sleep=4.0, location_diversity=0.1, mood=1)
    print(result)

    print("\n--- Demo Prediction (Healthy Student) ---")
    result = predict_risk(steps=9000, screen_night=20, sleep=7.5, location_diversity=0.8, mood=4)
    print(result)

"""
AuraMind — Agentic Reasoning Loop (LangGraph)

Flow:
  sensor_data → [predict_risk] → [reason] → [execute]

Decisions:
  risk < 0.4   → none        (stay silent)
  0.4–0.7      → nudge       (send empathetic message to student)
  > 0.7        → alert       (notify parent with AI-generated tip)
"""

import os
import pickle
import pandas as pd
from typing import TypedDict, Literal
from langgraph.graph import StateGraph, END
from google import genai
from dotenv import load_dotenv

load_dotenv()

# ── Load ML Model ──────────────────────────────────────────────────────────────
MODEL_PATH = os.path.join(os.path.dirname(__file__), "ml", "model.pkl")

def load_model():
    with open(MODEL_PATH, "rb") as f:
        return pickle.load(f)

_saved = load_model()
_ml_model = _saved["model"]
_features  = _saved["features"]

# ── Gemini Client ──────────────────────────────────────────────────────────────
_gemini = genai.Client(api_key=os.getenv("GEMINI_API_KEY"))
GEMINI_MODEL = os.getenv("GEMINI_MODEL", "gemini-2.0-flash")

# ── Agent State ────────────────────────────────────────────────────────────────
class AgentState(TypedDict):
    student_id: str
    student_name: str
    steps_per_day: int
    screen_time_night: int
    sleep_hours: float
    location_diversity: float
    mood_score: int
    # filled in by nodes
    risk_score: float
    risk_level: str   # "low" | "moderate" | "high"
    action: str       # "none" | "nudge_student" | "alert_parent"
    message: str


# ── Node 1: Predict Risk ───────────────────────────────────────────────────────
def predict_risk(state: AgentState) -> AgentState:
    row = pd.DataFrame([[
        state["steps_per_day"],
        state["screen_time_night"],
        state["sleep_hours"],
        state["location_diversity"],
        state["mood_score"],
    ]], columns=_features)

    proba = _ml_model.predict_proba(row)[0]
    predicted_class = int(_ml_model.predict(row)[0])  # 0=healthy, 1=moderate, 2=high

    # risk_score = combined "at-risk" probability (moderate + high)
    risk_score = round(float(proba[1] + proba[2]), 3)

    label_map = {0: "low", 1: "moderate", 2: "high"}
    risk_level = label_map[predicted_class]

    return {**state, "risk_score": risk_score, "risk_level": risk_level}


# ── Node 2: Reason (decide action) ────────────────────────────────────────────
def reason(state: AgentState) -> AgentState:
    if state["risk_level"] == "low":
        action = "none"
    elif state["risk_level"] == "moderate":
        action = "nudge_student"
    else:
        action = "alert_parent"

    return {**state, "action": action}


# ── Node 3: Execute (generate message via Gemini) ─────────────────────────────
def execute(state: AgentState) -> AgentState:
    action = state["action"]
    name   = state["student_name"]

    if action == "none":
        return {**state, "message": ""}

    if action == "nudge_student":
        prompt = (
            f"You are a caring AI wellness assistant. "
            f"A student named {name} has been showing signs of mild stress: "
            f"only {state['steps_per_day']} steps today, "
            f"{state['screen_time_night']} minutes of late-night screen time, "
            f"and {state['sleep_hours']} hours of sleep. "
            f"Write ONE short, warm, non-alarming nudge message (under 30 words) "
            f"to gently encourage them. Do not mention data or numbers."
        )
    else:  # alert_parent
        prompt = (
            f"You are an AI wellness advisor for parents. "
            f"A student named {name} is showing high-risk behavioral patterns: "
            f"only {state['steps_per_day']} steps, "
            f"{state['screen_time_night']} mins of late-night screen usage, "
            f"{state['sleep_hours']}h sleep, mood score {state['mood_score']}/5. "
            f"Write ONE short, actionable parenting tip (under 40 words) "
            f"to help the parent connect with their child today. "
            f"Be warm and practical."
        )

    try:
        response = _gemini.models.generate_content(model=GEMINI_MODEL, contents=prompt)
        message = response.text.strip()
    except Exception as e:
        print(f"[Gemini fallback] {e}")
        # Fallback messages if Gemini is unreachable
        if action == "nudge_student":
            message = "Hey, take a short break and step outside for a few minutes. You've got this! 💪"
        else:
            message = f"{name} may need some extra attention today. Try having a relaxed conversation over a meal together."

    return {**state, "message": message}


# ── Router: skip execute if no action needed ───────────────────────────────────
def route_after_reason(state: AgentState) -> Literal["execute", "__end__"]:
    if state["action"] == "none":
        return "__end__"
    return "execute"


# ── Build Graph ────────────────────────────────────────────────────────────────
graph = StateGraph(AgentState)
graph.add_node("predict_risk", predict_risk)
graph.add_node("reason", reason)
graph.add_node("execute", execute)

graph.set_entry_point("predict_risk")
graph.add_edge("predict_risk", "reason")
graph.add_conditional_edges("reason", route_after_reason, {
    "execute": "execute",
    "__end__": END,
})
graph.add_edge("execute", END)

agent = graph.compile()


# ── Public helper ──────────────────────────────────────────────────────────────
def run_agent(
    student_id: str,
    student_name: str,
    steps_per_day: int,
    screen_time_night: int,
    sleep_hours: float,
    location_diversity: float,
    mood_score: int,
) -> dict:
    """
    Run the full agentic reasoning loop for one student data point.
    Returns the final state with risk_score, risk_level, action, and message.
    """
    initial_state: AgentState = {
        "student_id": student_id,
        "student_name": student_name,
        "steps_per_day": steps_per_day,
        "screen_time_night": screen_time_night,
        "sleep_hours": sleep_hours,
        "location_diversity": location_diversity,
        "mood_score": mood_score,
        "risk_score": 0.0,
        "risk_level": "low",
        "action": "none",
        "message": "",
    }
    result = agent.invoke(initial_state)
    return {
        "student_id": result["student_id"],
        "risk_score": result["risk_score"],
        "risk_level": result["risk_level"],
        "action": result["action"],
        "message": result["message"],
    }


# ── Quick test ─────────────────────────────────────────────────────────────────
if __name__ == "__main__":
    print("=== LOW RISK ===")
    r = run_agent("s1", "Arjun", steps_per_day=9000, screen_time_night=15,
                  sleep_hours=7.5, location_diversity=0.8, mood_score=4)
    print(r)

    print("\n=== MODERATE RISK ===")
    r = run_agent("s2", "Priya", steps_per_day=3000, screen_time_night=90,
                  sleep_hours=5.5, location_diversity=0.3, mood_score=2)
    print(r)

    print("\n=== HIGH RISK ===")
    r = run_agent("s3", "Chetak", steps_per_day=500, screen_time_night=210,
                  sleep_hours=3.5, location_diversity=0.05, mood_score=1)
    print(r)

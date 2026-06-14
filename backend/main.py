"""
AuraMind — FastAPI Backend

Endpoints:
  POST /sensor-data          → receive student sensor data, run agent, store result
  GET  /risk/{student_id}    → get latest risk score for a student
  GET  /alerts/{parent_id}   → get all high-risk alerts for a parent's linked student
  GET  /health               → quick health check
"""

import os
from datetime import datetime
from fastapi import FastAPI, HTTPException
from pydantic import BaseModel, Field
from supabase import create_client, Client
from dotenv import load_dotenv
from agent import run_agent

load_dotenv()

app = FastAPI(title="AuraMind API", version="1.0.0")

# ── Supabase Client ────────────────────────────────────────────────────────────
supabase: Client = create_client(
    os.getenv("SUPABASE_URL"),
    os.getenv("SUPABASE_KEY"),
)


# ── Request / Response Schemas ─────────────────────────────────────────────────
class SensorData(BaseModel):
    student_id: str
    student_name: str
    steps_per_day: int       = Field(..., ge=0, le=50000)
    screen_time_night: int   = Field(..., ge=0, le=600)   # minutes
    sleep_hours: float       = Field(..., ge=0.0, le=24.0)
    location_diversity: float = Field(..., ge=0.0, le=1.0)
    mood_score: int          = Field(..., ge=1, le=5)


class AgentResult(BaseModel):
    student_id: str
    risk_score: float
    risk_level: str
    action: str
    message: str
    timestamp: str
    # Sensor context — included so the parent app can show "why" the risk was high
    steps_per_day: int | None = None
    screen_time_night: int | None = None
    sleep_hours: float | None = None
    location_diversity: float | None = None
    mood_score: int | None = None


# ── Routes ─────────────────────────────────────────────────────────────────────

@app.get("/health")
def health():
    return {"status": "ok", "service": "AuraMind API"}


@app.post("/sensor-data", response_model=AgentResult)
def receive_sensor_data(data: SensorData):
    """
    Main endpoint: receives sensor data from the student app,
    runs the agentic reasoning loop, stores the result in Supabase,
    and returns the decision.
    """
    # 1. Store raw sensor log
    supabase.table("sensor_logs").insert({
        "student_id":           data.student_id,
        "steps_per_day":        data.steps_per_day,
        "screen_time_night_mins": data.screen_time_night,
        "sleep_hours":          data.sleep_hours,
        "location_diversity":   data.location_diversity,
    }).execute()

    # 2. Store mood log
    supabase.table("mood_logs").insert({
        "student_id":  data.student_id,
        "mood_score":  data.mood_score,
    }).execute()

    # 3. Run the agentic reasoning loop
    result = run_agent(
        student_id        = data.student_id,
        student_name      = data.student_name,
        steps_per_day     = data.steps_per_day,
        screen_time_night = data.screen_time_night,
        sleep_hours       = data.sleep_hours,
        location_diversity= data.location_diversity,
        mood_score        = data.mood_score,
    )

    # 4. Log the intervention decision
    supabase.table("interventions").insert({
        "student_id": result["student_id"],
        "risk_score": result["risk_score"],
        "risk_level": result["risk_level"],
        "action":     result["action"],
        "message":    result["message"],
    }).execute()

    return AgentResult(
        **result,
        timestamp=datetime.utcnow().isoformat(),
        steps_per_day=data.steps_per_day,
        screen_time_night=data.screen_time_night,
        sleep_hours=data.sleep_hours,
        location_diversity=data.location_diversity,
        mood_score=data.mood_score,
    )


@app.get("/risk/{student_id}", response_model=AgentResult)
def get_latest_risk(student_id: str):
    """
    Returns the most recent risk assessment for a student.
    Used by the Student App to show their current wellness score.
    """
    res = (
        supabase.table("interventions")
        .select("*")
        .eq("student_id", student_id)
        .order("timestamp", desc=True)
        .limit(1)
        .execute()
    )

    if not res.data:
        raise HTTPException(status_code=404, detail="No data found for this student")

    row = res.data[0]
    return AgentResult(
        student_id        = student_id,
        risk_score        = row["risk_score"],
        risk_level        = row["risk_level"],
        action            = row["action"],
        message           = row["message"],
        timestamp         = row["timestamp"],
        steps_per_day     = row.get("steps_per_day"),
        screen_time_night = row.get("screen_time_night"),
        sleep_hours       = row.get("sleep_hours"),
        location_diversity= row.get("location_diversity"),
        mood_score        = row.get("mood_score"),
    )


@app.get("/history/{student_id}")
def get_student_history(student_id: str):
    """
    Returns the last 7 sensor logs, mood logs, and interventions for a student.
    Used by the Student App's My Data screen.
    """
    sensors_res = (
        supabase.table("sensor_logs")
        .select("*")
        .eq("student_id", student_id)
        .order("timestamp", desc=True)
        .limit(7)
        .execute()
    )

    mood_res = (
        supabase.table("mood_logs")
        .select("*")
        .eq("student_id", student_id)
        .order("timestamp", desc=True)
        .limit(7)
        .execute()
    )

    interventions_res = (
        supabase.table("interventions")
        .select("*")
        .eq("student_id", student_id)
        .order("timestamp", desc=True)
        .limit(7)
        .execute()
    )

    return {
        "sensor_logs":   sensors_res.data,
        "mood_logs":     mood_res.data,
        "interventions": interventions_res.data,
    }


@app.get("/alerts/{parent_id}")
def get_alerts_for_parent(parent_id: str, student_id: str = None):
    """
    Returns all high-risk alerts for the student linked to this parent.
    Demo shortcut: pass ?student_id=... to skip the parent DB lookup.
    Used by the Parent App dashboard.
    """
    if not student_id:
        # Look up which student is linked to this parent
        user_res = (
            supabase.table("users")
            .select("linked_student_id, name")
            .eq("id", parent_id)
            .single()
            .execute()
        )

        if not user_res.data:
            raise HTTPException(status_code=404, detail="Parent not found")

        student_id = user_res.data.get("linked_student_id")
        if not student_id:
            raise HTTPException(status_code=404, detail="No linked student found")

    # Fetch high-risk interventions for that student
    alerts_res = (
        supabase.table("interventions")
        .select("*")
        .eq("student_id", student_id)
        .eq("risk_level", "high")
        .order("timestamp", desc=True)
        .limit(20)
        .execute()
    )

    # Fetch last 7 days of risk scores (for trend chart)
    trend_res = (
        supabase.table("interventions")
        .select("risk_score, risk_level, timestamp")
        .eq("student_id", student_id)
        .order("timestamp", desc=True)
        .limit(7)
        .execute()
    )

    return {
        "student_id": student_id,
        "alerts":     alerts_res.data,
        "trend":      trend_res.data,
    }

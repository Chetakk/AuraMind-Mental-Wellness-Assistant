import axios from "axios";
import { BACKEND_URL, DEMO_STUDENT, MOCK_MODE } from "../config";

const client = axios.create({
  baseURL: BACKEND_URL,
  timeout: 10000,
  headers: { "ngrok-skip-browser-warning": "true" },
});

// ─── Mock responses for UI development without a running backend ─────────────

const MOCK_RISK = {
  risk_score:  0.38,
  risk_level:  "moderate",
  action:      "Exercise",
  message:     "You seem a bit stressed. Try a short walk today!",
};

function mockDelay() {
  return new Promise((res) => setTimeout(res, 600));
}

// ─── API calls ────────────────────────────────────────────────────────────────

export async function sendSensorData({ steps, screenNight, sleep, locationDiversity, mood }) {
  if (MOCK_MODE) {
    await mockDelay();
    return MOCK_RISK;
  }
  const res = await client.post("/sensor-data", {
    student_id:          DEMO_STUDENT.id,
    student_name:        DEMO_STUDENT.name,
    steps_per_day:       steps,
    screen_time_night:   screenNight,
    sleep_hours:         sleep,
    location_diversity:  locationDiversity,
    mood_score:          mood,
  });
  return res.data;
}

export async function getLatestRisk() {
  if (MOCK_MODE) {
    await mockDelay();
    return MOCK_RISK;
  }
  const res = await client.get(`/risk/${DEMO_STUDENT.id}`);
  return res.data;
}

export async function getHistory() {
  if (MOCK_MODE) {
    await mockDelay();
    return { sensor_logs: [], mood_logs: [], interventions: [] };
  }
  const res = await client.get(`/history/${DEMO_STUDENT.id}`);
  return res.data;
}

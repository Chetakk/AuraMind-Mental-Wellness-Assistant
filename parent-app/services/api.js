import axios from "axios";
import { BACKEND_URL, DEMO_STUDENT_ID, DEMO_PARENT_ID } from "../config";

const client = axios.create({
  baseURL: BACKEND_URL,
  timeout: 10000,
  headers: { "ngrok-skip-browser-warning": "true" },
});

// Get latest risk + real 7-day trend for the parent's linked student
export async function getStudentAlerts() {
  const [riskRes, alertsRes] = await Promise.all([
    client.get(`/risk/${DEMO_STUDENT_ID}`),
    client.get(`/alerts/${DEMO_PARENT_ID}?student_id=${DEMO_STUDENT_ID}`),
  ]);
  return {
    latest: riskRes.data,
    trend: alertsRes.data.trend,
  };
}

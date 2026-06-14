# AuraMind — Developer Reference

A complete walkthrough of how the codebase is structured, how data flows, and where the critical logic lives.

---

## Table of Contents

1. [Project Structure](#1-project-structure)
2. [Tech Stack](#2-tech-stack)
3. [Running Locally](#3-running-locally)
4. [Health Connect Integration](#4-health-connect-integration)
5. [Sensor Data Collection](#5-sensor-data-collection)
6. [Data Flow: End to End](#6-data-flow-end-to-end)
7. [Backend API](#7-backend-api)
8. [Database Schema](#8-database-schema)
9. [The Agentic Loop](#9-the-agentic-loop)
10. [ML Risk Model](#10-ml-risk-model)
11. [Student App Screens](#11-student-app-screens)
12. [Parent App Screens](#12-parent-app-screens)
13. [Local Storage (AsyncStorage)](#13-local-storage-asyncstorage)
14. [Notifications](#14-notifications)
15. [Demo Mode](#15-demo-mode)
16. [Environment Variables](#16-environment-variables)

---

## 1. Project Structure

```
Mental-Health-Help-Ai/
├── backend/                    # FastAPI server + AI agent + ML model
│   ├── main.py                 # HTTP endpoints (4 routes)
│   ├── agent.py                # LangGraph agentic pipeline
│   ├── seed_demo.py            # Seeds Supabase with demo data
│   ├── test_agent.py           # Agent unit tests
│   ├── requirements.txt
│   ├── .env                    # SUPABASE_URL, SUPABASE_KEY, GEMINI_API_KEY
│   └── ml/
│       ├── generate_data.py    # Generates 1500-row synthetic training set
│       ├── train_model.py      # Trains + saves XGBoost model
│       ├── model.pkl           # Serialized trained classifier
│       └── student_data.csv    # Generated training data
│
├── student-app/                # React Native (Expo) — student-facing app
│   ├── App.js                  # Root: navigation, permissions, night-screen tracker
│   ├── config.js               # Backend URL + hardcoded demo student ID
│   ├── package.json
│   ├── screens/
│   │   ├── HomeScreen.js       # Wellness dashboard, sleep logger, sync button
│   │   └── MoodScreen.js       # Emoji mood picker (1–5)
│   └── services/
│       ├── api.js              # Axios calls to backend
│       └── sensors.js          # Health Connect, GPS, screen-time logic
│
└── parent-app/                 # React Native (Expo) — parent-facing app
    ├── App.js                  # Root: navigation, 15-second polling loop
    ├── config.js               # Backend URL + demo parent/student IDs
    ├── package.json
    ├── screens/
    │   ├── DashboardScreen.js  # 7-day risk chart, current status
    │   └── AlertScreen.js      # High-risk detail + risk factor breakdown
    └── services/
        └── api.js              # API calls for risk + alerts + trends
```

---

## 2. Tech Stack

| Layer | Technology |
|---|---|
| Student & Parent Apps | React Native 0.81 + Expo SDK 54 |
| Health Sensor Access | `react-native-health-connect` v3.5 |
| Location | `expo-location` |
| Notifications | `expo-notifications` |
| HTTP Client | Axios |
| Backend | FastAPI + Uvicorn (Python 3.11) |
| AI Agent Framework | LangGraph (StateGraph) |
| LLM for Messages | Google Gemini 2.0 Flash (`google-genai`) |
| Risk Classifier | XGBoost (3-class) via scikit-learn |
| Database | Supabase (PostgreSQL) |
| Public Tunnel (dev) | Ngrok |

---

## 3. Running Locally

### Backend

```bash
cd backend
pip install -r requirements.txt
# fill in .env (see §16)
uvicorn main:app --reload --port 8000

# expose publicly for mobile apps
ngrok http 8000
# copy the https://xxxx.ngrok-free.app URL
```

### Student App

```bash
cd student-app
npm install
# set BACKEND_URL in config.js to your Ngrok URL
npx expo start --dev-client
```

### Parent App

```bash
cd parent-app
npm install
# set BACKEND_URL in config.js to your Ngrok URL
npx expo start --dev-client --port 8082
```

> Both apps require a physical Android device for Health Connect to work. Health Connect is not available in the Android emulator.

---

## 4. Health Connect Integration

**File:** [student-app/services/sensors.js](student-app/services/sensors.js)

**Package:** `react-native-health-connect` (v3.5.0)

Health Connect is Android's unified health data platform. The app requests permission at startup and reads step count on-demand.

### Initialization & Permission

```js
// sensors.js — called once at app startup via App.js
import { initialize, requestPermission, readRecords } from 'react-native-health-connect';

await initialize();
await requestPermission([
  { accessType: 'read', recordType: 'Steps' },
]);
```

`initialize()` returns `true` if Health Connect is available on the device. If it returns `false` (emulator or unsupported device), `getSteps()` returns `0` as a safe fallback.

### Reading Step Count

```js
// sensors.js:19-38
export async function getSteps() {
  try {
    const isInit = await initialize();
    if (!isInit) return 0;

    const now = new Date();
    const startOfDay = new Date(now);
    startOfDay.setHours(0, 0, 0, 0);

    const result = await readRecords('Steps', {
      timeRangeFilter: {
        operator: 'between',
        startTime: startOfDay.toISOString(),
        endTime: now.toISOString(),
      },
    });

    // sum all step records for today
    return result.records.reduce((sum, r) => sum + r.count, 0);
  } catch {
    return 0;
  }
}
```

**Key details:**
- Reads the current calendar day (midnight → now), not a rolling 24 hours
- Sums all individual `Steps` records (each record = one continuous activity session)
- Catches all errors and returns `0` — never crashes the UI

### What Health Connect Does NOT Track

Sleep hours and mood are **not** read from Health Connect. Sleep is a manual input (user taps +/−), and mood is the emoji picker. This was a deliberate choice: manual inputs are more reliable for emotional/subjective data.

---

## 5. Sensor Data Collection

**File:** [student-app/services/sensors.js](student-app/services/sensors.js)

There are four data signals collected from the student device:

### 5.1 Steps Per Day

Covered in §4. Read from Health Connect. Returns integer (e.g. `4823`).

### 5.2 Night Screen Time

**How it works:** The root `App.js` listens to React Native's `AppState` event. When the app moves to the background after 10 PM and comes back to the foreground, it calculates elapsed minutes and accumulates them in AsyncStorage.

```js
// App.js:37 — AppState listener
AppState.addEventListener('change', nextState => {
  if (nextState === 'background') {
    backgroundTime = Date.now();
  } else if (nextState === 'active' && backgroundTime) {
    const mins = (Date.now() - backgroundTime) / 60000;
    const hour = new Date().getHours();
    if (hour >= 22 || hour < 6) {
      // only counts if it's after 10 PM or before 6 AM
      accumulateNightScreenMins(mins);
    }
  }
});
```

Storage key: `screen_mins_YYYY-MM-DD`

```js
// sensors.js:46-62
export async function getNightScreenMins() {
  const key = `screen_mins_${todayKey()}`;
  const val = await AsyncStorage.getItem(key);
  return val ? parseFloat(val) : 0;
}

export async function accumulateNightScreenMins(mins) {
  const key = `screen_mins_${todayKey()}`;
  const current = await getNightScreenMins();
  await AsyncStorage.setItem(key, String(current + mins));
}
```

### 5.3 Location Diversity

**Purpose:** Measures how many distinct places the student visited today. Higher diversity = more social/outdoor activity = lower risk signal.

**How it works:**

```js
// sensors.js:90-117
export async function recordAndGetLocationDiversity() {
  try {
    const { status } = await Location.requestForegroundPermissionsAsync();
    if (status !== 'granted') return 0;

    const loc = await Location.getCurrentPositionAsync({
      accuracy: Location.Accuracy.Low,  // low accuracy = faster + less battery
      timeout: 1500,                     // 1.5 second cap so UI doesn't hang
    });

    const GRID = 0.005; // ~500m grid cells
    const gridLat = Math.round(loc.coords.latitude / GRID) * GRID;
    const gridLon = Math.round(loc.coords.longitude / GRID) * GRID;
    const cell = `${gridLat},${gridLon}`;

    // load today's recorded points
    const key = `location_points_${todayKey()}`;
    const existing = JSON.parse(await AsyncStorage.getItem(key) || '[]');

    if (!existing.includes(cell)) {
      const updated = [...existing, cell].slice(-20); // max 20 points stored
      await AsyncStorage.setItem(key, JSON.stringify(updated));
    }

    return existing.length; // number of distinct grid cells visited
  } catch {
    return 0;
  }
}
```

**Privacy note:** Raw GPS coordinates are never sent to the server. Only the count of distinct 500m grid cells is sent (`location_diversity: 3`).

### 5.4 Sleep Hours

Manual input in `HomeScreen.js`. User taps `+` / `−` buttons to adjust in 0.5h steps (range 0–12). Persisted per day:

```js
// HomeScreen.js:77-87
const storeSleep = async (hours) => {
  const key = `sleep_hours_${todayKey()}`;
  await AsyncStorage.setItem(key, String(hours));
  setSleepHours(hours);
};
```

### 5.5 Mood Score

Set on `MoodScreen.js` via emoji buttons (1 = Terrible, 5 = Great). Submitted to backend as part of the sync payload.

### Collecting Everything at Sync Time

When the user taps **Sync & Analyze Now**, `HomeScreen.js` calls all four sensors in parallel:

```js
// HomeScreen.js — handleSync()
const [steps, nightMins, locationDiv] = await Promise.all([
  getSteps(),
  getNightScreenMins(),
  recordAndGetLocationDiversity(),
]);
const sleep = await getSleepHours();

await submitSensorData({
  student_id, student_name,
  steps_per_day: steps,
  screen_time_night: nightMins,
  sleep_hours: sleep,
  location_diversity: locationDiv,
  mood_score: riskData?.mood_score ?? 3,
});
```

---

## 6. Data Flow: End to End

```
STUDENT APP
  │
  │  User taps "Sync & Analyze Now"
  │
  ├─ Health Connect ──────────────────────► steps_per_day (int)
  ├─ AsyncStorage (screen_mins) ──────────► screen_time_night (float, minutes)
  ├─ GPS + grid snap ─────────────────────► location_diversity (int, # cells)
  ├─ AsyncStorage (sleep_hours) ──────────► sleep_hours (float)
  └─ Last mood submitted ─────────────────► mood_score (1–5)
       │
       │  POST /sensor-data
       ▼
BACKEND (FastAPI — main.py)
  │
  ├─ INSERT into sensor_logs (raw data)
  ├─ INSERT into mood_logs (mood_score)
  │
  └─ run_agent(state) ──────────────────────────────────────────────────┐
       │                                                                  │
       │  LangGraph — agent.py                                           │
       │                                                                  │
       ├─ NODE 1: predict_risk()                                         │
       │    XGBoost.predict_proba([steps, screen, sleep, loc, mood])     │
       │    risk_score = P(moderate) + P(high)                          │
       │    risk_level = "low" | "moderate" | "high"                    │
       │                                                                  │
       ├─ NODE 2: reason()                                               │
       │    low      → action = "none"                                   │
       │    moderate → action = "nudge_student"                         │
       │    high     → action = "alert_parent"                          │
       │                                                                  │
       └─ NODE 3: execute()  (skipped if action = "none")               │
            Gemini 2.0 Flash generates a personalized message           │
            ── nudge: short warm encouragement for student              │
            ── alert: actionable tip for parent                         │
       │                                                                  │
       ◄─────────────────────────────────────────────────────────────────┘
  │
  ├─ INSERT into interventions (risk_score, risk_level, action, message)
  │
  └─ RETURN AgentResult { risk_score, risk_level, action, message, timestamp }
       │
       ▼
STUDENT APP
  ├─ Wellness Score = (1 - risk_score) × 100
  ├─ Show status badge (great / moderate / high risk)
  ├─ IF action = "nudge_student" → push local notification with Gemini message
  └─ IF action = "alert_parent"  → silent on student side

PARENT APP (polling every 15s)
  ├─ GET /risk/{student_id}     → latest AgentResult
  ├─ GET /alerts/{parent_id}    → 7-day trend array
  ├─ Render risk chart + status card
  └─ IF risk transitions to "high" → push notification to parent
```

---

## 7. Backend API

**File:** [backend/main.py](backend/main.py)

All four endpoints, their payloads, and what they do:

### `POST /sensor-data`

Main endpoint. Receives sensor snapshot, stores it, runs the agent, returns the decision.

**Request body:**
```json
{
  "student_id": "uuid",
  "student_name": "Alex",
  "steps_per_day": 4200,
  "screen_time_night": 45.5,
  "sleep_hours": 6.0,
  "location_diversity": 2,
  "mood_score": 3
}
```

**Response:**
```json
{
  "risk_score": 0.72,
  "risk_level": "high",
  "action": "alert_parent",
  "message": "Alex may need some extra attention today...",
  "timestamp": "2026-04-22T14:30:00Z"
}
```

### `GET /risk/{student_id}`

Returns the most recent intervention for a student. Used by the student app on load and by the parent app for real-time status.

### `GET /alerts/{parent_id}?student_id=<uuid>`

Returns two things:
- `alerts`: list of high-risk interventions (action = "alert_parent")
- `trend`: 7 daily entries `{ date, risk_score, risk_level, sensor_breakdown }` for the chart

### `GET /health`

Liveness check. Returns `{ "status": "ok" }`.

---

## 8. Database Schema

Hosted on **Supabase** (PostgreSQL). Four tables:

### `users`
| Column | Type | Notes |
|---|---|---|
| `id` | uuid | Primary key |
| `role` | text | `"student"` or `"parent"` |
| `name` | text | |
| `email` | text | |
| `linked_student_id` | uuid | Set on parent rows; FK to student user |

### `sensor_logs`
| Column | Type | Notes |
|---|---|---|
| `id` | uuid | |
| `student_id` | uuid | FK to users |
| `steps_per_day` | int | |
| `screen_time_night_mins` | float | |
| `sleep_hours` | float | |
| `location_diversity` | float | Number of distinct grid cells |
| `created_at` | timestamptz | |

### `mood_logs`
| Column | Type | Notes |
|---|---|---|
| `id` | uuid | |
| `student_id` | uuid | FK to users |
| `mood_score` | int | 1–5 |
| `created_at` | timestamptz | |

### `interventions`
| Column | Type | Notes |
|---|---|---|
| `id` | uuid | |
| `student_id` | uuid | FK to users |
| `risk_score` | float | 0.0–1.0 |
| `risk_level` | text | `"low"` / `"moderate"` / `"high"` |
| `action` | text | `"none"` / `"nudge_student"` / `"alert_parent"` |
| `message` | text | Gemini-generated text (null if action = "none") |
| `timestamp` | timestamptz | |

---

## 9. The Agentic Loop

**File:** [backend/agent.py](backend/agent.py)

Built with **LangGraph** (`StateGraph`). Three nodes run sequentially; the third is conditionally skipped.

### State Object

```python
class AgentState(TypedDict):
    student_id: str
    student_name: str
    steps_per_day: int
    screen_time_night: int
    sleep_hours: float
    location_diversity: float
    mood_score: int
    # filled by nodes:
    risk_score: float
    risk_level: str     # "low" | "moderate" | "high"
    action: str         # "none" | "nudge_student" | "alert_parent"
    message: str
```

### Node 1 — `predict_risk()`

Loads `ml/model.pkl` (XGBoost) and runs inference.

```python
def predict_risk(state: AgentState) -> AgentState:
    features = pd.DataFrame([{
        'steps_per_day':       state['steps_per_day'],
        'screen_time_night':   state['screen_time_night'],
        'sleep_hours':         state['sleep_hours'],
        'location_diversity':  state['location_diversity'],
        'mood_score':          state['mood_score'],
    }])
    proba = model.predict_proba(features)[0]   # [P(low), P(moderate), P(high)]
    risk_score = float(proba[1] + proba[2])    # combined non-low probability

    if proba[2] > 0.7:
        risk_level = "high"
    elif proba[1] > 0.4:
        risk_level = "moderate"
    else:
        risk_level = "low"

    return {**state, 'risk_score': risk_score, 'risk_level': risk_level}
```

### Node 2 — `reason()`

Deterministic rule: maps risk level to an action. No LLM involved here.

```python
def reason(state: AgentState) -> AgentState:
    action_map = {
        "low":      "none",
        "moderate": "nudge_student",
        "high":     "alert_parent",
    }
    return {**state, 'action': action_map[state['risk_level']]}
```

### Conditional Edge

After `reason()`, LangGraph checks the action. If it is `"none"`, execution stops. Otherwise it continues to `execute()`. This avoids unnecessary Gemini API calls for healthy students.

```python
def route_after_reason(state: AgentState):
    return "execute" if state['action'] != "none" else "__end__"

graph.add_conditional_edges("reason", route_after_reason, {
    "execute": "execute",
    "__end__": END,
})
```

### Node 3 — `execute()`

Calls Gemini to generate a personalized message. Two different prompts depending on action:

**nudge_student prompt:**
```
You are a caring AI wellness assistant. A student named {name} has been
showing signs of mild stress: {sensor_breakdown}. Write ONE short, warm,
non-alarming nudge message (under 30 words) to gently encourage them.
Do not mention data or numbers.
```

**alert_parent prompt:**
```
You are an AI wellness advisor for parents. A student named {name} is
showing high-risk behavioral patterns: {sensor_breakdown}. Write ONE
short, actionable parenting tip (under 40 words) to help the parent
connect with their child today. Be warm and practical.
```

`sensor_breakdown` is a plain-English summary built from the state (e.g. `"only 3,200 steps, 72 minutes of night screen time, 5.5 hours sleep"`).

**Fallback messages** (used if Gemini API fails):
- nudge: `"Hey, take a short break and step outside for a few minutes. You've got this!"`
- alert: `"{name} may need some extra attention today. Try having a relaxed conversation over a meal together."`

### Graph Wiring

```python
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

# called from main.py:
result = agent.invoke(initial_state)
```

---

## 10. ML Risk Model

**Files:** [backend/ml/generate_data.py](backend/ml/generate_data.py), [backend/ml/train_model.py](backend/ml/train_model.py), [backend/ml/model.pkl](backend/ml/model.pkl)

### Features (5 inputs)

| Feature | Healthy range | High-risk range |
|---|---|---|
| `steps_per_day` | 7000–12000 | < 3000 |
| `screen_time_night` | 0–30 min | > 90 min |
| `sleep_hours` | 7–9 h | < 5 h |
| `location_diversity` | 4–8 locations | 0–1 |
| `mood_score` | 4–5 | 1–2 |

### Training Data

1500 synthetic samples generated by `generate_data.py`. Each row has a ground-truth label (0 = healthy, 1 = moderate, 2 = high risk) determined by how many features are in the unhealthy range.

### Model

XGBoost classifier (`XGBClassifier`) with 3 output classes. Serialized to `model.pkl` with `pickle`.

To retrain:
```bash
cd backend/ml
python generate_data.py   # regenerates student_data.csv
python train_model.py     # trains + overwrites model.pkl
```

### Risk Score Calculation

```python
proba = model.predict_proba(features)[0]  # [P(class0), P(class1), P(class2)]
risk_score = proba[1] + proba[2]          # probability of being non-healthy
```

The Wellness Score shown in the student app is:

```
wellness_score = Math.round((1 - risk_score) * 100)
```

---

## 11. Student App Screens

### HomeScreen — [student-app/screens/HomeScreen.js](student-app/screens/HomeScreen.js)

The main dashboard. Shows current wellness and lets the user sync.

**Key UI elements:**
- **Wellness Score ring** — large circular display, color-coded (green / amber / red)
- **Status badge** — text label derived from `risk_level` ("You're doing great!" / "Take it easy" / "High alert")
- **Sleep Logger** — `−` / `+` buttons, 0.5h steps, 0–12h range; stored in AsyncStorage daily
- **Stat cards** — Steps (from Health Connect), Risk Level badge, Last Action taken by agent
- **Sync & Analyze Now button** — triggers sensor collection + API call + shows result
- **Demo FAB** (flask icon, bottom right) — opens modal to simulate Low/Moderate/High scenarios without writing to DB

**Sync flow in HomeScreen:**
```
handleSync()
  → setLoading(true)
  → getSteps() + getNightScreenMins() + recordAndGetLocationDiversity() [parallel]
  → getSleepHours()
  → api.submitSensorData(payload)
  → setRiskData(response)
  → if action = "nudge_student" → scheduleLocalNotification(message)
  → setLoading(false)
```

### MoodScreen — [student-app/screens/MoodScreen.js](student-app/screens/MoodScreen.js)

Single-purpose screen for logging mood.

- Five emoji buttons: 😢 😟 😐 😊 😄 (values 1–5)
- Tapping an emoji highlights it and sets the mood score
- Submit button calls `api.submitMood({ student_id, mood_score })`
- On successful nudge from backend, displays the Gemini message in an alert dialog

---

## 12. Parent App Screens

### DashboardScreen — [parent-app/screens/DashboardScreen.js](parent-app/screens/DashboardScreen.js)

Main view for parents.

**Key UI elements:**
- **Current status card** — risk level badge + wellness score + last sync time
- **7-day line chart** — `react-native-chart-kit`; Y-axis labeled Low/Mid/High; tappable data points
- **Week navigator** — Previous / Current week buttons using `weekOffset` state
- **Point detail modal** — tapping a chart point shows that day's sensor breakdown
- **Auto-refresh** — `useEffect` sets a 15-second interval calling `fetchData()` on mount

**Polling logic (App.js):**
```js
// parent-app/App.js
useEffect(() => {
  const interval = setInterval(async () => {
    const latest = await api.getRisk(STUDENT_ID);
    if (latest.risk_level === 'high' && lastRiskLevel !== 'high') {
      scheduleNotification("High risk alert for your child");
    }
    setLastRiskLevel(latest.risk_level);
  }, 15000);
  return () => clearInterval(interval);
}, []);
```

### AlertScreen — [parent-app/screens/AlertScreen.js](parent-app/screens/AlertScreen.js)

Shown when the parent taps a high-risk notification or a red chart point.

**Sections:**
- **AI Recommendation card** — displays the Gemini-generated alert message
- **Risk factors list** — four factors, each color-coded:
  - Sleep hours (red if < 6h)
  - Location diversity (red if < 2)
  - Night screen time (red if > 60 min)
  - Mood score (red if ≤ 2)
- **Reason text** — one sentence per factor explaining why it matters
- **5 parenting tips** — static actionable suggestions (hardcoded for now)

---

## 13. Local Storage (AsyncStorage)

All device-local state is keyed by date (`YYYY-MM-DD`) so it resets each new day automatically.

| Key pattern | Stored by | Read by | Content |
|---|---|---|---|
| `sleep_hours_YYYY-MM-DD` | HomeScreen (+/− buttons) | sensors.js `getSleepHours()` | Float (hours) |
| `screen_mins_YYYY-MM-DD` | App.js AppState listener | sensors.js `getNightScreenMins()` | Float (minutes) |
| `location_points_YYYY-MM-DD` | sensors.js `recordAndGetLocationDiversity()` | same function | JSON array of `"lat,lon"` strings (max 20) |

---

## 14. Notifications

**Package:** `expo-notifications`

Both apps request notification permissions on first launch.

### Student App

When the agent returns `action = "nudge_student"`, the student app schedules a local notification immediately:

```js
await Notifications.scheduleNotificationAsync({
  content: {
    title: "AuraMind Wellness Check",
    body: message,  // Gemini-generated nudge
  },
  trigger: null,    // fire immediately
});
```

When `action = "alert_parent"`, the student app shows no notification to the student.

### Parent App

The 15-second polling loop in `App.js` compares the latest `risk_level` to the previously seen value. If it transitions to `"high"`, it fires a local notification:

```js
await Notifications.scheduleNotificationAsync({
  content: {
    title: "⚠️ AuraMind Alert",
    body: "Your child may need your attention today.",
  },
  trigger: null,
});
```

> Note: This is local push only — there is no FCM/APNs server-side push implementation yet. Parent must have app open or in background for polling to work.

---

## 15. Demo Mode

Both apps have a hidden **Demo FAB** (flask icon, bottom-right corner). Tapping it opens a modal with three scenario buttons: Low Risk / Moderate Risk / High Risk.

**Student App:** Overrides local `riskData` state with a hardcoded mock `AgentResult`. No API call, no DB write. The wellness ring and badge update immediately.

**Parent App:** Overrides the dashboard with pre-seeded demo data for the selected week offset. Sensor breakdowns are realistic-looking values for each scenario.

This exists for demos and presentations where live sensor data is unavailable.

---

## 16. Environment Variables

**File:** `backend/.env`

```env
SUPABASE_URL=https://your-project.supabase.co
SUPABASE_KEY=eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...
GEMINI_API_KEY=AIzaSy...
GEMINI_MODEL=gemini-2.0-flash
```

**Frontend config:** `student-app/config.js` and `parent-app/config.js`

```js
export const BACKEND_URL = 'https://xxxx.ngrok-free.app';
export const DEMO_STUDENT_ID = 'uuid-of-seeded-student';
export const DEMO_PARENT_ID  = 'uuid-of-seeded-parent';   // parent-app only
```

Update `BACKEND_URL` every time you restart Ngrok (free tier gives a new URL each session).

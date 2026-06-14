# 🧠 AuraMind — Agentic AI Mental Wellness System

> A proactive mental-wellness ecosystem for the **student–parent** ecosystem. Instead of daily surveys, AuraMind passively senses behaviour (steps, sleep, screen time, location diversity, mood) and uses an **Agentic AI** to decide — on its own — whether to stay silent, gently nudge the student, or alert the parent.

<p align="left">
  <img alt="Python" src="https://img.shields.io/badge/Python-3.11+-3776AB?logo=python&logoColor=white">
  <img alt="FastAPI" src="https://img.shields.io/badge/FastAPI-0.115-009688?logo=fastapi&logoColor=white">
  <img alt="LangGraph" src="https://img.shields.io/badge/LangGraph-Agent-1C3C3C">
  <img alt="Gemini" src="https://img.shields.io/badge/Gemini-2.0%20Flash-4285F4?logo=googlegemini&logoColor=white">
  <img alt="XGBoost" src="https://img.shields.io/badge/XGBoost-Classifier-EB5E28">
  <img alt="Expo" src="https://img.shields.io/badge/Expo-SDK%2054-000020?logo=expo&logoColor=white">
  <img alt="Supabase" src="https://img.shields.io/badge/Supabase-Postgres-3FCF8E?logo=supabase&logoColor=white">
</p>

**Official Title:** Mental Health Monitoring and Early Intervention System
**Author:** Chetak Kumar Mahato (23BCA0105) · **Course:** UBCA398J – Project-I, VIT Vellore · **Guide:** Dr. Mohanraj G.

---

## 📑 Table of Contents

- [Why AuraMind](#-why-auramind)
- [Key Features](#-key-features)
- [System Architecture](#-system-architecture)
- [The Agentic Loop](#-the-agentic-loop)
- [ML Risk Model](#-ml-risk-model)
- [Tech Stack](#-tech-stack)
- [Repository Structure](#-repository-structure)
- [Getting Started](#-getting-started)
- [Environment Variables](#-environment-variables)
- [API Reference](#-api-reference)
- [Database Schema](#-database-schema)
- [Demo Mode](#-demo-mode)
- [Roadmap](#-roadmap)
- [Academic Context](#-academic-context)

---

## 🎯 Why AuraMind

Mental-health issues in students often go unnoticed until they become severe. Students rarely fill out long wellness forms, and parents lack *objective* insight into behavioural changes like social isolation, disrupted sleep, or inactivity.

Most wellness apps are **reactive** — they show you a chart of your past mood. AuraMind is **proactive**: the AI reasons like a counselor and acts *before* a crisis escalates, while respecting privacy (parents see trends and scores, not raw GPS traces).

---

## ✨ Key Features

- 🛰️ **Passive behavioural sensing** — steps, night screen time, sleep, location diversity, and 1-tap mood, collected in the background.
- 🤖 **Agentic reasoning loop** — a LangGraph pipeline (`predict → reason → act`) that decides the right intervention automatically.
- 🎚️ **Tiered intervention** — stay silent (low), nudge the student (moderate), or alert the parent (high) to avoid notification fatigue.
- 💬 **AI-generated messages** — Gemini writes warm, contextual nudges and actionable parenting tips, with hard-coded fallbacks if the API is unreachable.
- 📈 **Parent dashboard** — 7-day risk-trend chart, live alerts, and a detailed alert view.
- 🧪 **Built-in demo mode** — simulate Low / Moderate / High scenarios instantly for a viva or demo, no real sensors required.

---

## 🏗 System Architecture

```
 Student Phone                  Laptop / Backend                  Parent Phone
 ─────────────                  ────────────────                  ────────────
 [Student App]                  [FastAPI Server]                  [Parent App]
      │                                │                                │
      │── POST /sensor-data ──────────▶│                                │
      │   steps, sleep, screen,        │── XGBoost  → risk_score        │
      │   location, mood               │── LangGraph Agent              │
      │                                │     predict_risk → reason →    │
      │                                │     execute (Gemini)           │
      │◀── risk, action, message ──────│                                │
      │                                │── persist to Supabase ────────▶│
      │                                │   (sensor / mood / intervention)│
      │                                │◀── GET /alerts/{parent} ───────│
      │                                │── alerts + 7-day trend ───────▶│
```

---

## 🧩 The Agentic Loop

The heart of the project lives in [`backend/agent.py`](backend/agent.py) — a 3-node **LangGraph** state machine.

| Node | Role |
|------|------|
| **`predict_risk`** | Runs the 5 behavioural features through the XGBoost classifier → `risk_score` (0.0–1.0) and `risk_level` (`low` / `moderate` / `high`). `risk_score = P(moderate) + P(high)`. |
| **`reason`** | Maps the risk level to an action. If the level is `low`, the graph short-circuits and skips the next node. |
| **`execute`** | Calls **Gemini** to generate a personalised message — a `< 30`-word nudge for the student or a `< 40`-word parenting tip for the parent. Falls back to canned messages if Gemini fails. |

```
[predict_risk] ──▶ [reason] ──▶ (action == none) ──▶ END
                       │
                       └──▶ (nudge / alert) ──▶ [execute] ──▶ END
```

| Risk level | Predicted class | Action |
|------------|-----------------|--------|
| 🟢 Low | healthy | `none` — stay silent |
| 🟡 Moderate | at-risk | `nudge_student` — gentle push notification |
| 🔴 High | high-risk | `alert_parent` — notify parent with an actionable tip |

---

## 📊 ML Risk Model

An **XGBoost** 3-class classifier trained locally on synthetic data.

- **Features:** `steps_per_day`, `screen_time_night`, `sleep_hours`, `location_diversity`, `mood_score`
- **Classes:** `0 = healthy`, `1 = moderate risk`, `2 = high risk`
- **Data:** generated by [`ml/generate_data.py`](backend/ml/generate_data.py) → [`ml/student_data.csv`](backend/ml/student_data.csv)
- **Artifact:** [`ml/train_model.py`](backend/ml/train_model.py) pickles `{ "model", "features" }` to `ml/model.pkl`, loaded once at server startup.

| Class | Pattern (illustrative) |
|-------|------------------------|
| Healthy | 5000+ steps · `< 60` min night screen · 6.5–9 h sleep · high location diversity · good mood |
| Moderate | 2000–6000 steps · 60–150 min night screen · 4.5–6.5 h sleep |
| High | `< 2500` steps · 120–300 min night screen · 3–5 h sleep · low diversity · low mood |

Retrain anytime with:

```bash
cd backend/ml
python generate_data.py   # (re)build the synthetic dataset
python train_model.py     # train + save model.pkl
```

---

## 🛠 Tech Stack

| Layer | Technology |
|-------|------------|
| Student / Parent apps | React Native + **Expo SDK 54** (RN 0.81, React 19) |
| Backend API | **FastAPI** + Uvicorn |
| Agentic brain | **LangGraph** + **Gemini** (`google-genai`, default `gemini-2.0-flash`) |
| ML | **XGBoost** + scikit-learn / pandas / numpy |
| Database & Auth | **Supabase** (PostgreSQL) |
| Charts | `react-native-chart-kit` (parent app) |
| Sensors | `expo-sensors`, `expo-location`, `react-native-health-connect` |
| Notifications | `expo-notifications` (local push) |
| Demo tunnel | **Ngrok** (exposes local backend to the phones) |

---

## 📁 Repository Structure

```
Mental-Health-Help-Ai/
├── backend/
│   ├── main.py            # FastAPI routes (sensor-data, risk, history, alerts, health)
│   ├── agent.py           # LangGraph agentic loop (predict → reason → execute)
│   ├── config.py          # LATEST_RISK_MODE toggle ("last" vs "today_avg")
│   ├── seed_demo.py       # Insert demo users into Supabase
│   ├── simulate.py        # CLI: POST a low/moderate/high scenario to a running server
│   ├── test_agent.py      # Local agent pipeline tests
│   ├── requirements.txt
│   └── ml/
│       ├── generate_data.py   # Build synthetic training data
│       ├── train_model.py     # Train + save XGBoost model
│       ├── student_data.csv   # Synthetic dataset
│       └── model.pkl          # Trained model artifact
├── student-app/
│   ├── App.js             # Navigation, notifications, permissions
│   ├── config.js          # BACKEND_URL, MOCK_MODE, demo student
│   ├── screens/
│   │   ├── HomeScreen.js      # Wellness score, sync, sleep logger, demo menu
│   │   ├── MoodScreen.js      # 1-tap emoji mood picker
│   │   └── DetailsScreen.js   # "My Data" — recent sensor/mood/intervention history
│   └── services/
│       ├── api.js            # Backend calls
│       └── sensors.js        # Steps, screen time, location, sleep
├── parent-app/
│   ├── App.js             # Navigation, notification polling
│   ├── config.js          # BACKEND_URL, demo IDs
│   ├── screens/
│   │   ├── DashboardScreen.js # Risk status + 7-day chart + demo menu
│   │   └── AlertScreen.js     # Full alert detail view
│   └── services/api.js
├── setup/                 # Step-by-step setup guides
│   ├── supabase-setup.md
│   ├── gemini-setup.md
│   └── ngrok-setup.md
├── DEV_README.md          # Deep-dive developer documentation
└── README.md
```

> ℹ️ Looking for a deeper, code-level walkthrough? See **[DEV_README.md](DEV_README.md)** and the guides in **[`setup/`](setup/)**.

---

## 🚀 Getting Started

### Prerequisites

- Python **3.11+**
- Node.js **18+** and the [Expo CLI](https://docs.expo.dev/)
- A free [Supabase](https://supabase.com) project (tables created — see [`setup/supabase-setup.md`](setup/supabase-setup.md))
- A [Gemini API key](https://aistudio.google.com/app/apikey) (see [`setup/gemini-setup.md`](setup/gemini-setup.md))
- An Android device with a dev build, plus [Ngrok](https://ngrok.com) for the demo (see [`setup/ngrok-setup.md`](setup/ngrok-setup.md))

### 1 · Backend

```bash
cd backend
python -m venv venv
source venv/Scripts/activate      # Windows (Git Bash) — use venv\Scripts\activate on PowerShell
pip install -r requirements.txt

# create backend/.env (see below), then:
uvicorn main:app --reload --port 8000
```

The API is now live at `http://localhost:8000` (interactive docs at `/docs`).

### 2 · Expose it with Ngrok

```bash
ngrok http 8000
```

Copy the `https://xxxx.ngrok-free.app` URL and set it as `BACKEND_URL` in both
[`student-app/config.js`](student-app/config.js) and [`parent-app/config.js`](parent-app/config.js).

### 3 · Student app

```bash
cd student-app
npm install
npx expo start --dev-client
```

### 4 · Parent app

```bash
cd parent-app
npm install
npx expo start --dev-client --port 8082
```

---

## 🔐 Environment Variables

Create a `backend/.env` file:

```env
SUPABASE_URL=https://your-project.supabase.co
SUPABASE_KEY=your-service-or-anon-key
GEMINI_API_KEY=your-gemini-api-key
GEMINI_MODEL=gemini-2.0-flash   # optional — this is the default
```

> ⚠️ Never commit `.env`, real Supabase keys, or `model.pkl` with sensitive data. Add them to `.gitignore` before pushing.

---

## 🌐 API Reference

Base URL: your Ngrok tunnel (or `http://localhost:8000`).

| Method | Endpoint | Description |
|--------|----------|-------------|
| `GET`  | `/health` | Health check → `{ "status": "ok", "service": "AuraMind API" }` |
| `POST` | `/sensor-data` | Receive student behaviour, run the agentic loop, persist results, return the decision |
| `GET`  | `/risk/{student_id}` | Latest risk assessment for a student (student app home) |
| `GET`  | `/history/{student_id}` | Last 7 sensor logs, mood logs, and interventions (student "My Data") |
| `GET`  | `/alerts/{parent_id}?student_id=...` | High-risk alerts + 7-day trend for the parent dashboard |

<details>
<summary><strong>POST /sensor-data</strong> — request &amp; response</summary>

**Request**

```json
{
  "student_id": "11111111-1111-1111-1111-111111111111",
  "student_name": "Chetak",
  "steps_per_day": 3200,
  "screen_time_night": 95,
  "sleep_hours": 5.5,
  "location_diversity": 0.3,
  "mood_score": 2
}
```

**Response**

```json
{
  "student_id": "11111111-1111-1111-1111-111111111111",
  "risk_score": 0.62,
  "risk_level": "moderate",
  "action": "nudge_student",
  "message": "You've been indoors a lot lately — a short walk outside might feel good. 🌿",
  "timestamp": "2026-06-14T08:30:00.000000",
  "steps_per_day": 3200,
  "screen_time_night": 95,
  "sleep_hours": 5.5,
  "location_diversity": 0.3,
  "mood_score": 2
}
```

</details>

---

## 🗄 Database Schema (Supabase)

<details>
<summary>Expand tables</summary>

**`users`**

| Column | Type | Notes |
|--------|------|-------|
| `id` | uuid | PK |
| `role` | text | `student` or `parent` |
| `name` | text | Display name |
| `email` | text | Email |
| `linked_student_id` | uuid | For parents → their child |

**`sensor_logs`**

| Column | Type | Notes |
|--------|------|-------|
| `student_id` | uuid | FK → users |
| `steps_per_day` | int | Daily steps |
| `screen_time_night_mins` | int | Minutes of screen use after 10 PM |
| `sleep_hours` | float | Hours slept |
| `location_diversity` | float | 0.0–1.0, unique places visited |

**`mood_logs`**

| Column | Type | Notes |
|--------|------|-------|
| `student_id` | uuid | FK → users |
| `mood_score` | int | 1 (Terrible) – 5 (Great) |

**`interventions`**

| Column | Type | Notes |
|--------|------|-------|
| `student_id` | uuid | FK → users |
| `risk_score` | float | 0.0–1.0 |
| `risk_level` | text | low / moderate / high |
| `action` | text | none / nudge_student / alert_parent |
| `message` | text | Gemini-generated message |
| `timestamp` | timestamptz | Auto-generated |

</details>

---

## 🧪 Demo Mode

For a viva or offline demo, both apps include a **demo menu** that simulates Low / Moderate / High scenarios instantly — no real sensors needed. From a running backend you can also fire scenarios from the CLI:

```bash
cd backend
python simulate.py low        # or: moderate | high
```

Use the **Sync & Analyze Now** button on the student app for *real* data that flows through to the parent dashboard via Supabase.

---

## 🗺 Roadmap

- [x] Synthetic data + XGBoost risk model
- [x] LangGraph agentic loop (predict → reason → execute)
- [x] Student & parent Expo apps with notifications
- [x] Parent dashboard with 7-day trend + alerts
- [ ] Real background sensing (location diversity, night screen time, sleep via Health Connect / Apple Health)
- [ ] User-facing privacy explanations & granular opt-in/out
- [ ] Battery & sampling-interval optimisation
- [ ] On-demand AI chat companion (Phase 6)

---

## 🎓 Academic Context

| | |
|---|---|
| **Project** | Mental Health Monitoring and Early Intervention System |
| **Student** | Chetak Kumar Mahato — 23BCA0105 |
| **Course** | UBCA398J – Project-I, Dept. of Computer Applications |
| **Institution** | Vellore Institute of Technology (VIT), Vellore |
| **Guide** | Dr. Mohanraj G., Assistant Professor Sr. Grade 2 |
| **Semester** | Winter 2025–2026 |
| **Keywords** | Agentic AI · Mental-Health Monitoring · Behavioural Analytics · Early Intervention |

---

<p align="center"><em>Built with care for student well-being. 💙</em></p>
```
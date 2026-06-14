# Supabase Setup Guide for AuraMind

## Step 1: Create a Supabase Account
1. Go to **https://supabase.com**
2. Click **"Start your project"**
3. Sign up with GitHub or Google (free)

## Step 2: Create a New Project
1. Click **"New Project"**
2. Fill in:
   - **Name:** `auramind`
   - **Database Password:** choose a strong password (save it!)
   - **Region:** pick the closest to you
3. Click **"Create new project"** — wait ~2 minutes for it to spin up

## Step 3: Get Your API Keys
1. In your project dashboard, go to **Settings > API** (left sidebar)
2. Copy these two values:
   - **Project URL** → looks like `https://xxxxxxxxxxxx.supabase.co`
   - **anon / public key** → long JWT string
3. Paste them into `backend/.env`:
   ```
   SUPABASE_URL=https://xxxxxxxxxxxx.supabase.co
   SUPABASE_KEY=your_anon_public_key_here
   ```

## Step 4: Create the Database Tables
1. In your project dashboard, go to **SQL Editor** (left sidebar)
2. Click **"New query"**
3. Paste the following SQL and click **"Run"**:

```sql
-- Enable UUID generation
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- Users table (both students and parents)
CREATE TABLE users (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  role TEXT NOT NULL CHECK (role IN ('student', 'parent')),
  name TEXT NOT NULL,
  email TEXT UNIQUE NOT NULL,
  linked_student_id UUID REFERENCES users(id),
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- SensorLogs (passive behavioral data from student's phone)
CREATE TABLE sensor_logs (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  student_id UUID REFERENCES users(id) ON DELETE CASCADE,
  timestamp TIMESTAMPTZ DEFAULT NOW(),
  steps_per_day INT DEFAULT 0,
  screen_time_night_mins INT DEFAULT 0,
  sleep_hours FLOAT DEFAULT 0,
  location_diversity FLOAT DEFAULT 0
);

-- MoodLogs (emoji mood picker entries)
CREATE TABLE mood_logs (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  student_id UUID REFERENCES users(id) ON DELETE CASCADE,
  timestamp TIMESTAMPTZ DEFAULT NOW(),
  mood_score INT CHECK (mood_score BETWEEN 1 AND 5)
);

-- Interventions (AI decision log — what the agent decided and did)
CREATE TABLE interventions (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  student_id UUID REFERENCES users(id) ON DELETE CASCADE,
  timestamp TIMESTAMPTZ DEFAULT NOW(),
  risk_score FLOAT,
  risk_level TEXT CHECK (risk_level IN ('low', 'moderate', 'high')),
  action TEXT CHECK (action IN ('none', 'nudge_student', 'alert_parent')),
  message TEXT
);
```

4. You should see **"Success. No rows returned"** — that means all tables were created.

## Step 5: Verify Tables Exist
1. Go to **Table Editor** (left sidebar)
2. You should see: `users`, `sensor_logs`, `mood_logs`, `interventions`

## Done!
Your Supabase project is ready. Go back to `backend/.env` and confirm your keys are saved.

Next step: [Get your Gemini API key](./gemini-setup.md)

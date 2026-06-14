import { initialize, requestPermission, readRecords } from 'react-native-health-connect';
import * as Location from "expo-location";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { AppState } from "react-native";

// ─── Helpers ────────────────────────────────────────────────────────────────

function todayKey() {
  return new Date().toISOString().slice(0, 10); // "YYYY-MM-DD"
}

function isNightHour(date) {
  const h = date.getHours();
  return h >= 22 || h < 6;
}

// ─── Steps (24 h history) ────────────────────────────────────────────────────

async function getSteps() {
  try {
    const initialized = await initialize();
    if (!initialized) return 0;
    const granted = await requestPermission([{ accessType: 'read', recordType: 'Steps' }]);
    if (!granted.length) return 0;
    const end = new Date();
    const start = new Date(end);
    start.setHours(0, 0, 0, 0);
    const { records } = await readRecords('Steps', {
      timeRangeFilter: {
        operator: 'between',
        startTime: start.toISOString(),
        endTime: end.toISOString(),
      },
    });
    return records.reduce((sum, r) => sum + r.count, 0);
  } catch {
    return 0;
  }
}

// ─── Screen time (night proxy) ────────────────────────────────────────────────

// Called from App.js on every AppState change.
// Tracks when the app is "active" during night hours and accumulates minutes.
let _nightSessionStart = null;

export async function recordNightScreenTime(nextState) {
  const now = new Date();

  if (nextState === "active" && isNightHour(now)) {
    _nightSessionStart = now;
  } else if (nextState === "background" || nextState === "inactive") {
    if (_nightSessionStart && isNightHour(_nightSessionStart)) {
      const mins = Math.round((now - _nightSessionStart) / 60000);
      if (mins > 0) {
        const key = `screen_mins_${todayKey()}`;
        const prev = parseInt((await AsyncStorage.getItem(key)) ?? "0", 10);
        await AsyncStorage.setItem(key, String(prev + mins));
      }
    }
    _nightSessionStart = null;
  }
}

async function getNightScreenMins() {
  try {
    const val = await AsyncStorage.getItem(`screen_mins_${todayKey()}`);
    return val ? parseInt(val, 10) : 0;
  } catch {
    return 0;
  }
}

// ─── Sleep hours ─────────────────────────────────────────────────────────────

export async function saveSleepHours(hours) {
  await AsyncStorage.setItem(`sleep_hours_${todayKey()}`, String(hours));
}

export async function getSleepHours() {
  try {
    const val = await AsyncStorage.getItem(`sleep_hours_${todayKey()}`);
    return val ? parseFloat(val) : null;
  } catch {
    return null;
  }
}

// ─── Location diversity ───────────────────────────────────────────────────────

async function recordAndGetLocationDiversity() {
  try {
    const { status } = await Location.getForegroundPermissionsAsync();
    if (status !== "granted") return 0;

    const pos = await Promise.race([
      Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Low }),
      new Promise((_, reject) => setTimeout(() => reject(new Error("timeout")), 1500)),
    ]);
    const { latitude: lat, longitude: lng } = pos.coords;

    const key = `location_points_${todayKey()}`;
    const raw = await AsyncStorage.getItem(key);
    const points = raw ? JSON.parse(raw) : [];

    points.push({ lat, lng, ts: Date.now() });
    const trimmed = points.slice(-20); // keep max 20
    await AsyncStorage.setItem(key, JSON.stringify(trimmed));

    // Snap to 500 m grid cells (0.005° ≈ 500 m)
    const cells = new Set(
      trimmed.map((p) => `${Math.floor(p.lat / 0.005)},${Math.floor(p.lng / 0.005)}`)
    );
    return Math.min(1.0, cells.size / trimmed.length);
  } catch {
    return 0;
  }
}

// ─── Public API ───────────────────────────────────────────────────────────────

export async function collectAllSensors() {
  const [steps, screenNight, locationDiversity, sleep] = await Promise.all([
    getSteps(),
    getNightScreenMins(),
    recordAndGetLocationDiversity(),
    getSleepHours(),
  ]);
  return { steps, screenNight, locationDiversity, sleep };
}

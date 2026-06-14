import React, { useState, useEffect } from "react";
import {
  View, Text, StyleSheet, TouchableOpacity,
  ActivityIndicator, ScrollView, Alert, Modal, Pressable,
} from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { BlurView } from "expo-blur";
import { Ionicons } from "@expo/vector-icons";
import { initialize, requestPermission, readRecords } from 'react-native-health-connect';
import * as Notifications from "expo-notifications";
import { getLatestRisk, sendSensorData } from "../services/api";
import { collectAllSensors, saveSleepHours, getSleepHours } from "../services/sensors";

const RISK_COLORS = { low: "#4CAF50", moderate: "#FF9800", high: "#F44336" };
const RISK_LABELS = { low: "You're doing great!", moderate: "Take it easy today", high: "Reach out if you need help" };

export default function HomeScreen({ navigation }) {
  const [riskData, setRiskData]         = useState(null);
  const [steps, setSteps]               = useState(0);
  const [loading, setLoading]           = useState(true);
  const [syncing, setSyncing]           = useState(false);
  const [sleepHours, setSleepHours]     = useState(7.0);
  const [sleepLogged, setSleepLogged]   = useState(false);
  const [showDemoMenu, setShowDemoMenu] = useState(false);

  async function loadSteps() {
    try {
      const initialized = await initialize();
      if (!initialized) return;
      const granted = await requestPermission([{ accessType: 'read', recordType: 'Steps' }]);
      if (!granted.length) return;
      const end = new Date();
      const start = new Date(end - 24 * 60 * 60 * 1000);
      const { records } = await readRecords('Steps', {
        timeRangeFilter: {
          operator: 'between',
          startTime: start.toISOString(),
          endTime: end.toISOString(),
        },
      });
      setSteps(records.reduce((sum, r) => sum + r.count, 0));
    } catch (_) {
      // Health Connect unavailable
    }
  }

  useEffect(() => {
    loadRisk();
    loadSleepState();
    loadSteps();
  }, []);

  useEffect(() => {
    const unsubscribe = navigation.addListener('focus', loadSteps);
    return unsubscribe;
  }, [navigation]);

  async function loadSleepState() {
    const stored = await getSleepHours();
    if (stored !== null) {
      setSleepHours(stored);
      setSleepLogged(true);
    }
  }

  async function loadRisk() {
    try {
      const data = await getLatestRisk();
      setRiskData(data);
    } catch (_) {
      // No data yet — first launch
    } finally {
      setLoading(false);
    }
  }

  function adjustSleep(delta) {
    setSleepHours((prev) => {
      const next = Math.min(12, Math.max(0, Math.round((prev + delta) * 2) / 2));
      return next;
    });
  }

  async function logSleep() {
    await saveSleepHours(sleepHours);
    setSleepLogged(true);
    Alert.alert("Sleep logged", `${sleepHours} hours saved for today.`);
  }

  const DEMO_RESULTS = {
    low:      { risk_score: 0.2, risk_level: "low",      action: "none",           message: null },
    moderate: { risk_score: 0.55, risk_level: "moderate", action: "nudge_student",  message: "You've been indoors a lot lately. How about a short walk outside? 🌿" },
    high:     { risk_score: 0.82, risk_level: "high",     action: "alert_parent",   message: null },
  };

  async function runDemo(level) {
    setSyncing(true);
    const result = DEMO_RESULTS[level];
    setRiskData(result);
    if (result.action === "nudge_student" && result.message) {
      await Notifications.scheduleNotificationAsync({
        content: { title: "AuraMind Nudge 💙", body: result.message, sound: true },
        trigger: null,
      });
    } else if (result.action === "alert_parent") {
      await Notifications.scheduleNotificationAsync({
        content: { title: "AuraMind 💙", body: "Hey, it's okay to have tough days. Try stepping outside or talking to someone you trust.", sound: true },
        trigger: null,
      });
    }
    setSyncing(false);
  }

  async function syncNow() {
    if (!sleepLogged) {
      Alert.alert("Log sleep first", "Please log your sleep hours before syncing.");
      return;
    }
    setSyncing(true);
    try {
      const sensors = await collectAllSensors();
      setSteps(sensors.steps);
      const result = await sendSensorData({
        steps:             sensors.steps,
        screenNight:       sensors.screenNight,
        sleep:             sensors.sleep ?? sleepHours,
        locationDiversity: sensors.locationDiversity,
        mood:              3, // neutral — user sets on Mood screen
      });
      setRiskData(result);
      if (result.action === "nudge_student" && result.message) {
        await Notifications.scheduleNotificationAsync({
          content: { title: "AuraMind Nudge 💙", body: result.message, sound: true },
          trigger: null,
        });
      } else if (result.action === "alert_parent") {
        await Notifications.scheduleNotificationAsync({
          content: { title: "AuraMind 💙", body: "Hey, it's okay to have tough days. Try stepping outside or talking to someone you trust.", sound: true },
          trigger: null,
        });
      }
    } catch (e) {
      Alert.alert("Error", "Could not reach the backend. Is it running?");
    } finally {
      setSyncing(false);
    }
  }

  const color = riskData ? RISK_COLORS[riskData.risk_level] : "#4ECDC4";
  const score = riskData ? Math.round((1 - riskData.risk_score) * 100) : null;

  return (
    <LinearGradient colors={["#E8F4F8", "#F0EEFF"]} style={styles.gradient}>
      <ScrollView contentContainerStyle={styles.container} showsVerticalScrollIndicator={false}>

        {/* Greeting Card */}
        <BlurView intensity={60} tint="light" style={styles.greetingCard}>
          <Text style={styles.greeting}>Hey, Chetak 👋</Text>
          <Text style={styles.subtitle}>Here's your wellness summary</Text>
        </BlurView>

        {/* Wellness Score Ring */}
        <View style={[styles.scoreRing, { borderColor: "#4ECDC4" }]}>
          {loading ? (
            <ActivityIndicator color="#4ECDC4" size="large" />
          ) : (
            <>
              <Text style={[styles.scoreNumber, { color: "#4ECDC4" }]}>{score ?? "--"}</Text>
              <Text style={styles.scoreLabel}>Wellness Score</Text>
            </>
          )}
        </View>

        {riskData && (
          <View style={[styles.statusBadge, { backgroundColor: color + "22" }]}>
            <Text style={[styles.statusText, { color }]}>
              {RISK_LABELS[riskData.risk_level]}
            </Text>
          </View>
        )}

        {/* Sleep banner */}
        {!sleepLogged && (
          <BlurView intensity={50} tint="light" style={styles.sleepBanner}>
            <Text style={styles.sleepBannerText}>Log your sleep before syncing</Text>
          </BlurView>
        )}

        {/* Sleep Logger */}
        <View style={styles.sleepCard}>
          <Text style={styles.sleepTitle}>Hours slept last night</Text>
          <View style={styles.sleepRow}>
            <TouchableOpacity style={styles.sleepBtn} onPress={() => adjustSleep(-0.5)}>
              <Text style={styles.sleepBtnText}>−</Text>
            </TouchableOpacity>
            <Text style={styles.sleepValue}>{sleepHours.toFixed(1)} h</Text>
            <TouchableOpacity style={styles.sleepBtn} onPress={() => adjustSleep(0.5)}>
              <Text style={styles.sleepBtnText}>+</Text>
            </TouchableOpacity>
          </View>
          <TouchableOpacity style={styles.sleepLogBtn} onPress={logSleep}>
            <Text style={styles.sleepLogBtnText}>{sleepLogged ? "Update Sleep" : "Log Sleep"}</Text>
          </TouchableOpacity>
        </View>

        {/* Stats Row */}
        <View style={styles.statsRow}>
          <StatCard label="Steps" value={steps.toLocaleString()} iconName="footsteps-outline" />
          <StatCard label="Risk Level" value={riskData?.risk_level ?? "—"} iconName="analytics-outline" />
          <StatCard label="Action" value={riskData?.action ?? "—"} iconName="flash-outline" />
        </View>

        {/* Sync Button */}
        <TouchableOpacity style={styles.syncBtnWrapper} onPress={syncNow} disabled={syncing} activeOpacity={0.85}>
          <LinearGradient colors={["#4ECDC4", "#A78BFA"]} style={styles.syncBtn} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }}>
            {syncing
              ? <ActivityIndicator color="#fff" />
              : <Text style={styles.syncBtnText}>Sync & Analyze Now</Text>
            }
          </LinearGradient>
        </TouchableOpacity>

        {/* Mood Button */}
        <TouchableOpacity style={styles.moodBtn} onPress={() => navigation.navigate("Mood")}>
          <Ionicons name="happy-outline" size={20} color="#4ECDC4" style={{ marginRight: 8 }} />
          <Text style={styles.moodBtnText}>Log Your Mood</Text>
        </TouchableOpacity>

      </ScrollView>

      {/* Demo FAB */}
      <TouchableOpacity style={styles.fab} onPress={() => setShowDemoMenu(true)}>
        <Ionicons name="flask-outline" size={24} color="#fff" />
      </TouchableOpacity>

      {/* Demo Menu Modal */}
      <Modal visible={showDemoMenu} transparent animationType="fade" onRequestClose={() => setShowDemoMenu(false)}>
        <Pressable style={styles.menuOverlay} onPress={() => setShowDemoMenu(false)}>
          <Pressable style={styles.menuSheet} onPress={() => {}}>
            <Text style={styles.menuTitle}>Demo Simulator</Text>
            {[
              { level: "low",      label: "Low Risk",  color: "#4CAF50" },
              { level: "moderate", label: "Moderate",  color: "#FF9800" },
              { level: "high",     label: "High Risk", color: "#F44336" },
            ].map(({ level, label, color }) => (
              <TouchableOpacity
                key={level}
                style={[styles.menuItem, { borderColor: color + "44" }]}
                onPress={() => { setShowDemoMenu(false); runDemo(level); }}
              >
                <View style={[styles.menuDot, { backgroundColor: color }]} />
                <Text style={[styles.menuItemText, { color }]}>{label}</Text>
              </TouchableOpacity>
            ))}
          </Pressable>
        </Pressable>
      </Modal>

    </LinearGradient>
  );
}

function StatCard({ label, value, iconName }) {
  return (
    <BlurView intensity={60} tint="light" style={styles.statCard}>
      <Ionicons name={iconName} size={22} color="#4ECDC4" style={styles.statIcon} />
      <Text style={styles.statValue}>{value}</Text>
      <Text style={styles.statLabel}>{label}</Text>
    </BlurView>
  );
}

const styles = StyleSheet.create({
  gradient:        { flex: 1 },
  container:       { flexGrow: 1, alignItems: "center", padding: 20, paddingTop: 16, paddingBottom: 90 },

  greetingCard:    {
    width: "100%", borderRadius: 20, padding: 16, marginBottom: 16,
    backgroundColor: "rgba(255,255,255,0.55)",
    borderWidth: 1, borderColor: "rgba(255,255,255,0.7)",
    overflow: "hidden",
  },
  greeting:        { fontSize: 26, fontWeight: "700", color: "#1A1A2E" },
  subtitle:        { fontSize: 14, color: "#6B7280", marginTop: 4 },

  scoreRing:       {
    width: 150, height: 150, borderRadius: 75,
    borderWidth: 7, justifyContent: "center", alignItems: "center",
    marginBottom: 12, backgroundColor: "rgba(255,255,255,0.55)",
    shadowColor: "#4ECDC4", shadowOpacity: 0.2, shadowRadius: 16,
  },
  scoreNumber:     { fontSize: 44, fontWeight: "800" },
  scoreLabel:      { fontSize: 13, color: "#6B7280", marginTop: 4 },

  statusBadge:     { paddingHorizontal: 16, paddingVertical: 6, borderRadius: 20, marginBottom: 12 },
  statusText:      { fontWeight: "600", fontSize: 14 },

  sleepBanner:     {
    borderRadius: 12, paddingHorizontal: 14, paddingVertical: 6,
    marginBottom: 8, width: "100%", alignItems: "center",
    backgroundColor: "rgba(255,243,200,0.6)",
    borderWidth: 1, borderColor: "rgba(255,255,255,0.7)",
    overflow: "hidden",
  },
  sleepBannerText: { color: "#856404", fontWeight: "600", fontSize: 13 },

  sleepCard:       {
    borderRadius: 16, padding: 12, width: "100%", marginBottom: 12,
    backgroundColor: "rgba(255,255,255,0.75)",
    borderWidth: 1, borderColor: "rgba(255,255,255,0.7)",
  },
  sleepTitle:      { fontSize: 15, fontWeight: "600", color: "#1A1A2E", marginBottom: 10, textAlign: "center" },
  sleepRow:        { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 16, marginBottom: 10 },
  sleepBtn:        {
    width: 36, height: 36, borderRadius: 18, backgroundColor: "rgba(167,139,250,0.15)",
    alignItems: "center", justifyContent: "center",
  },
  sleepBtnText:    { fontSize: 22, color: "#4ECDC4", fontWeight: "700", lineHeight: 26 },
  sleepValue:      { fontSize: 24, fontWeight: "800", color: "#1A1A2E", minWidth: 64, textAlign: "center" },
  sleepLogBtn:     {
    backgroundColor: "rgba(78,205,196,0.15)", borderRadius: 10, paddingVertical: 10,
    alignItems: "center",
  },
  sleepLogBtnText: { color: "#4ECDC4", fontWeight: "700", fontSize: 15 },

  statsRow:        { flexDirection: "row", gap: 10, marginBottom: 16, width: "100%" },
  statCard:        {
    flex: 1, borderRadius: 16, padding: 10,
    alignItems: "center",
    backgroundColor: "rgba(255,255,255,0.55)",
    borderWidth: 1, borderColor: "rgba(255,255,255,0.7)",
    overflow: "hidden",
  },
  statIcon:        { marginBottom: 6 },
  statValue:       { fontSize: 13, fontWeight: "700", color: "#1A1A2E", textTransform: "capitalize", textAlign: "center" },
  statLabel:       { fontSize: 11, color: "#6B7280", marginTop: 2 },

  syncBtnWrapper:  { width: "100%", borderRadius: 30, overflow: "hidden", marginBottom: 10 },
  syncBtn:         { paddingVertical: 14, alignItems: "center", borderRadius: 30 },
  syncBtnText:     { color: "#fff", fontWeight: "700", fontSize: 16 },

  moodBtn:         {
    borderWidth: 2, borderColor: "#4ECDC4", paddingHorizontal: 40, paddingVertical: 12,
    borderRadius: 30, width: "100%", alignItems: "center",
    flexDirection: "row", justifyContent: "center",
  },
  moodBtnText:     { color: "#4ECDC4", fontWeight: "700", fontSize: 16 },

  fab:             { position: "absolute", bottom: 100, right: 20, width: 52, height: 52, borderRadius: 26, backgroundColor: "#A78BFA", alignItems: "center", justifyContent: "center", elevation: 6, shadowColor: "#A78BFA", shadowOpacity: 0.4, shadowRadius: 8, shadowOffset: { width: 0, height: 4 } },

  menuOverlay:     { flex: 1, backgroundColor: "rgba(0,0,0,0.4)", justifyContent: "center", alignItems: "center" },
  menuSheet:       { backgroundColor: "#fff", borderRadius: 20, padding: 20, width: 240 },
  menuTitle:       { fontSize: 14, fontWeight: "700", color: "#6B7280", textAlign: "center", marginBottom: 14, textTransform: "uppercase", letterSpacing: 1 },
  menuItem:        { flexDirection: "row", alignItems: "center", padding: 14, borderRadius: 12, borderWidth: 1.5, marginBottom: 8 },
  menuDot:         { width: 10, height: 10, borderRadius: 5, marginRight: 10 },
  menuItemText:    { fontWeight: "700", fontSize: 15 },
});

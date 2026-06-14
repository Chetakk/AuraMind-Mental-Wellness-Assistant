import React, { useState, useEffect } from "react";
import {
  View, Text, StyleSheet, ScrollView,
  TouchableOpacity, ActivityIndicator, Dimensions, Modal, Pressable,
} from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { BlurView } from "expo-blur";
import { Ionicons } from "@expo/vector-icons";
import { LineChart } from "react-native-chart-kit";
import { getStudentAlerts } from "../services/api";
import { STUDENT_NAME } from "../config";

const SCREEN_W = Dimensions.get("window").width;
const RISK_COLORS = { low: "#4CAF50", moderate: "#FF9800", high: "#F44336" };
const MOOD_LABELS = ["", "Terrible 😞", "Bad 😔", "Okay 😐", "Good 😊", "Great 😄"];

// Returns the 7-day window starting weekOffset*7 days ago (0 = current week)
function getWeekDates(weekOffset = 0) {
  return Array.from({ length: 7 }, (_, i) => {
    const d = new Date();
    d.setDate(d.getDate() - (6 - i) - weekOffset * 7);
    return d;
  });
}

function formatLabel(date) {
  const days = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  return days[date.getDay()];
}

// Generate seeded demo scores per week so each week looks different
function getDemoScores(weekOffset) {
  const base = [0.2, 0.35, 0.45, 0.6, 0.75, 0.55, 0.8];
  const seed = weekOffset * 7;
  return base.map((v, i) => parseFloat(Math.min(1, Math.max(0.1, v + ((seed + i * 3) % 5) * 0.07 - 0.1)).toFixed(2)));
}

const DEMO_SENSOR_DATA = [
  { sleep: 7.5, screen: 15,  steps: 8200, locationDiv: 0.7,  mood: 4 },
  { sleep: 6.5, screen: 30,  steps: 6500, locationDiv: 0.5,  mood: 3 },
  { sleep: 5.5, screen: 55,  steps: 4000, locationDiv: 0.3,  mood: 3 },
  { sleep: 5.0, screen: 80,  steps: 3200, locationDiv: 0.2,  mood: 2 },
  { sleep: 4.5, screen: 110, steps: 2100, locationDiv: 0.15, mood: 1 },
  { sleep: 6.0, screen: 45,  steps: 5000, locationDiv: 0.4,  mood: 3 },
  { sleep: 4.0, screen: 130, steps: 1800, locationDiv: 0.1,  mood: 1 },
];

function scoreToLabel(score) {
  if (score >= 0.65) return "High";
  if (score >= 0.4)  return "Moderate";
  return "Low";
}

function getRiskLevel(score) {
  if (score >= 0.65) return "high";
  if (score >= 0.4)  return "moderate";
  return "low";
}

// Build chart data from real backend trend, filtered to the selected week
function buildChartData(trend, weekDates, isDemo, weekOffset) {
  const labels = weekDates.map(formatLabel);
  const demoScores = getDemoScores(weekOffset);

  if (isDemo || !trend || trend.length === 0) {
    return { labels, datasets: [{ data: demoScores }] };
  }

  const scores = weekDates.map(date => {
    const dateStr = date.toISOString().split("T")[0];
    const match = trend.find(r => r.timestamp?.startsWith(dateStr));
    return match ? parseFloat(match.risk_score.toFixed(2)) : null;
  });

  if (scores.every(s => s === null)) {
    return { labels, datasets: [{ data: demoScores }] };
  }

  return { labels, datasets: [{ data: scores.map(s => s ?? 0) }] };
}

function getRiskFactors(sensor) {
  return [
    {
      icon:   "moon-outline",
      label:  "Sleep",
      value:  `${sensor.sleep} hrs`,
      bad:    sensor.sleep < 6,
      reason: sensor.sleep < 6
        ? `Only ${sensor.sleep} hrs — below the healthy 6–9 hr range`
        : `${sensor.sleep} hrs — within healthy range`,
    },
    {
      icon:   "walk-outline",
      label:  "Going Out",
      value:  sensor.locationDiv < 0.3 ? "Stayed indoors" : "Went outside",
      bad:    sensor.locationDiv < 0.3,
      reason: sensor.locationDiv < 0.3
        ? "Barely left home — low physical activity and fresh air"
        : "Moved around — good location diversity",
    },
    {
      icon:   "phone-portrait-outline",
      label:  "Night Phone Use",
      value:  `${sensor.screen} mins after 10 PM`,
      bad:    sensor.screen > 60,
      reason: sensor.screen > 60
        ? `${sensor.screen} mins of screen use late at night — disrupts sleep`
        : "Light phone use at night — no red flags",
    },
    {
      icon:   "heart-outline",
      label:  "Mood",
      value:  MOOD_LABELS[sensor.mood],
      bad:    sensor.mood <= 2,
      reason: sensor.mood <= 2
        ? `Reported feeling ${MOOD_LABELS[sensor.mood]} — emotionally low`
        : `Reported feeling ${MOOD_LABELS[sensor.mood]} — mood was stable`,
    },
  ];
}

export default function DashboardScreen({ navigation }) {
  const [data, setData]                   = useState(null);
  const [loading, setLoading]             = useState(true);
  const [selectedPoint, setSelectedPoint] = useState(null);
  const [weekOffset, setWeekOffset]       = useState(0);
  const [isDemo, setIsDemo]               = useState(false);
  const [demoOverride, setDemoOverride]         = useState(null);
  const [demoScoresOverride, setDemoScoresOverride] = useState(null);
  const [showDemoMenu, setShowDemoMenu]         = useState(false);

  const PARENT_DEMO = {
    low:      { risk_score: 0.2,  risk_level: "low",      action: "none",          message: null,                                                                      scores: [0.1,  0.15, 0.18, 0.2,  0.22, 0.17, 0.19] },
    moderate: { risk_score: 0.55, risk_level: "moderate", action: "nudge_student", message: "Chetak seems a bit stressed. A relaxed conversation might help.",         scores: [0.38, 0.42, 0.48, 0.52, 0.55, 0.5,  0.53]  },
    high:     { risk_score: 0.82, risk_level: "high",     action: "alert_parent",  message: "Chetak may need some extra attention today. Try having a meal together.", scores: [0.62, 0.68, 0.72, 0.76, 0.82, 0.79, 0.85]  },
  };

  function runParentDemo(level) {
    const preset = PARENT_DEMO[level];
    setDemoOverride(preset);
    setDemoScoresOverride(preset.scores);
    setIsDemo(true);
  }

  useEffect(() => { loadData(); }, []);

  async function loadData() {
    setLoading(true);
    try {
      const result = await getStudentAlerts();
      setData(result);
      setIsDemo(false);
    } catch (_) {
      setIsDemo(true);
    } finally {
      setLoading(false);
    }
  }

  const weekDates  = getWeekDates(weekOffset);
  const weekLabels = weekDates.map(formatLabel);
  const baseData = demoScoresOverride
    ? { labels: weekLabels, datasets: [{ data: demoScoresOverride }] }
    : buildChartData(data?.trend, weekDates, isDemo, weekOffset);

  const chartData = {
    ...baseData,
    datasets: [
      ...baseData.datasets,
      { data: Array(baseData.datasets[0].data.length).fill(1), color: () => "transparent", strokeWidth: 0, withDots: false },
    ],
  };
  const chartScores = chartData.datasets[0].data;

  const latest    = demoOverride ?? data?.latest;
  const riskLevel = latest?.risk_level ?? "low";
  const riskColor = RISK_COLORS[riskLevel];
  const score     = latest ? Math.round((1 - latest.risk_score) * 100) : 72;

  // Week range label e.g. "15 Apr – 21 Apr"
  const weekStart = weekDates[0].toLocaleDateString("en-IN", { day: "numeric", month: "short" });
  const weekEnd   = weekDates[6].toLocaleDateString("en-IN", { day: "numeric", month: "short" });

  // Modal data
  const dayScore = selectedPoint !== null ? chartScores[selectedPoint] : 0;
  const dayLevel = getRiskLevel(dayScore);
  const dayColor = RISK_COLORS[dayLevel];
  const dayLabel = selectedPoint !== null
    ? weekDates[selectedPoint].toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short" })
    : "";
  const dayData  = selectedPoint !== null ? DEMO_SENSOR_DATA[selectedPoint] : null;
  const factors  = dayData ? getRiskFactors(dayData) : [];
  const badCount = factors.filter(f => f.bad).length;

  return (
    <LinearGradient colors={["#FFF0F7", "#FFF5F0"]} style={styles.gradient}>
      <ScrollView style={styles.container} showsVerticalScrollIndicator={false}>

        {/* Header */}
        <LinearGradient colors={["#E91E8C", "#FF6B9D"]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={styles.header}>
          <View style={styles.headerRow}>
            <View>
              <Text style={styles.headerTitle}>Parent Dashboard</Text>
              <Text style={styles.headerSub}>{STUDENT_NAME}'s Wellness</Text>
            </View>
            <View style={styles.headerBadge}>
              <Ionicons name="heart" size={20} color="#E91E8C" />
            </View>
          </View>
        </LinearGradient>

        {/* Current Status Card */}
        <BlurView intensity={60} tint="light" style={[styles.statusCard, { borderLeftColor: riskColor }]}>
          <View style={styles.statusLeft}>
            <Text style={styles.statusLabel}>Current Risk Level</Text>
            <Text style={[styles.statusValue, { color: riskColor }]}>{riskLevel.toUpperCase()}</Text>
            {latest?.message ? <Text style={styles.aiMessage}>💬 {latest.message}</Text> : null}
          </View>
          <View style={[styles.scoreBadge, { backgroundColor: riskColor }]}>
            <Text style={styles.scoreBadgeText}>{score}</Text>
            <Text style={styles.scoreBadgeLabel}>score</Text>
          </View>
        </BlurView>

        {/* Chart Section */}
        <View style={styles.chartHeader}>
          <Text style={styles.sectionTitle}>Weekly Risk Trend</Text>
          <Text style={styles.tapHint}>Tap a dot to see why</Text>
        </View>

        {/* Week Navigator */}
        <View style={styles.weekNav}>
          <TouchableOpacity onPress={() => { setWeekOffset(w => w + 1); setSelectedPoint(null); }} style={styles.weekNavBtn}>
            <Ionicons name="chevron-back" size={20} color="#E91E8C" />
          </TouchableOpacity>
          <Text style={styles.weekLabel}>{weekOffset === 0 ? "This Week" : weekOffset === 1 ? "Last Week" : `${weekStart} – ${weekEnd}`}</Text>
          <TouchableOpacity
            onPress={() => { setWeekOffset(w => Math.max(0, w - 1)); setSelectedPoint(null); }}
            style={[styles.weekNavBtn, weekOffset === 0 && styles.weekNavBtnDisabled]}
            disabled={weekOffset === 0}
          >
            <Ionicons name="chevron-forward" size={20} color={weekOffset === 0 ? "#D1D5DB" : "#E91E8C"} />
          </TouchableOpacity>
        </View>

        {/* Chart Card */}
        <View style={styles.chartCard}>
          <View style={styles.chartRow}>
            {/* Custom Y-axis labels */}
            <View style={styles.yAxis}>
              <Text style={[styles.yLabel, { color: "#F44336" }]}>High</Text>
              <Text style={[styles.yLabel, { color: "#FF9800" }]}>Mid</Text>
              <Text style={[styles.yLabel, { color: "#4CAF50" }]}>Low</Text>
            </View>
            <LineChart
              data={chartData}
              width={SCREEN_W - 100}
              height={170}
              chartConfig={{
                backgroundColor: "transparent",
                backgroundGradientFrom: "#FFF9FC",
                backgroundGradientTo: "#FFF9FC",
                backgroundGradientFromOpacity: 0,
                backgroundGradientToOpacity: 0,
                decimalPlaces: 1,
                color: (opacity = 1) => `${riskColor}${Math.round(opacity * 255).toString(16).padStart(2, "0")}`,
                labelColor: () => "#6B7280",
                propsForDots: { r: "6", strokeWidth: "2", stroke: riskColor },
              }}
              withVerticalLabels={true}
              withHorizontalLabels={false}
              onDataPointClick={({ index }) => setSelectedPoint(index)}
              withShadow={false}
              bezier
              style={{ borderRadius: 12 }}
              fromZero
            />
          </View>


        </View>

        {/* Alert Button */}
        {riskLevel === "high" && (
          <TouchableOpacity
            style={styles.alertBtnWrapper}
            onPress={() => navigation.navigate("Alert", { data: latest, sensorData: DEMO_SENSOR_DATA[6] })}
            activeOpacity={0.85}
          >
            <LinearGradient colors={["#F44336", "#E91E8C"]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={styles.alertBtn}>
              <Ionicons name="warning-outline" size={20} color="#fff" style={{ marginRight: 8 }} />
              <Text style={styles.alertBtnText}>View Full Alert</Text>
            </LinearGradient>
          </TouchableOpacity>
        )}

        {/* Refresh */}
        <TouchableOpacity style={styles.refreshBtn} onPress={() => { setDemoOverride(null); setDemoScoresOverride(null); loadData(); }} activeOpacity={0.8}>
          {loading
            ? <ActivityIndicator color="#E91E8C" />
            : (
              <View style={styles.refreshRow}>
                <Ionicons name="refresh-outline" size={18} color="#E91E8C" style={{ marginRight: 6 }} />
                <Text style={styles.refreshBtnText}>Refresh</Text>
              </View>
            )
          }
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
                onPress={() => { setShowDemoMenu(false); runParentDemo(level); }}
              >
                <View style={[styles.menuDot, { backgroundColor: color }]} />
                <Text style={[styles.menuItemText, { color }]}>{label}</Text>
              </TouchableOpacity>
            ))}
          </Pressable>
        </Pressable>
      </Modal>

      {/* Day Detail Modal */}
      <Modal visible={selectedPoint !== null} transparent animationType="slide" onRequestClose={() => setSelectedPoint(null)}>
        <Pressable style={styles.modalOverlay} onPress={() => setSelectedPoint(null)}>
          <Pressable style={styles.modalSheet} onPress={() => {}}>

            <View style={styles.dragHandle} />

            <View style={styles.modalHeader}>
              <View>
                <Text style={styles.modalDay}>{dayLabel}</Text>
                <Text style={styles.modalSubtitle}>Risk breakdown for this day</Text>
              </View>
              <View style={[styles.riskPill, { backgroundColor: dayColor + "22", borderColor: dayColor }]}>
                <Text style={[styles.riskPillText, { color: dayColor }]}>{dayLevel.toUpperCase()}</Text>
                <Text style={[styles.riskPillScore, { color: dayColor }]}>{scoreToLabel(dayScore)}</Text>
              </View>
            </View>

            {badCount > 0 ? (
              <View style={styles.summaryBanner}>
                <Ionicons name="alert-circle" size={16} color="#F44336" style={{ marginRight: 6 }} />
                <Text style={styles.summaryText}>{badCount} risk factor{badCount > 1 ? "s" : ""} contributed to this score</Text>
              </View>
            ) : (
              <View style={[styles.summaryBanner, { backgroundColor: "#4CAF5015" }]}>
                <Ionicons name="checkmark-circle" size={16} color="#4CAF50" style={{ marginRight: 6 }} />
                <Text style={[styles.summaryText, { color: "#4CAF50" }]}>All indicators looked healthy this day</Text>
              </View>
            )}

            {factors.map((f, i) => (
              <View key={i} style={[styles.factorRow, f.bad && styles.factorRowBad]}>
                <View style={[styles.factorIcon, { backgroundColor: (f.bad ? "#F44336" : "#4CAF50") + "18" }]}>
                  <Ionicons name={f.icon} size={20} color={f.bad ? "#F44336" : "#4CAF50"} />
                </View>
                <View style={styles.factorBody}>
                  <Text style={styles.factorLabel}>{f.label}</Text>
                  <Text style={[styles.factorValue, { color: f.bad ? "#F44336" : "#1A1A2E" }]}>{f.value}</Text>
                  <Text style={styles.factorReason}>{f.reason}</Text>
                </View>
                <Ionicons name={f.bad ? "close-circle" : "checkmark-circle"} size={22} color={f.bad ? "#F44336" : "#4CAF50"} />
              </View>
            ))}

            <TouchableOpacity style={styles.modalClose} onPress={() => setSelectedPoint(null)}>
              <Text style={styles.modalCloseText}>Close</Text>
            </TouchableOpacity>

          </Pressable>
        </Pressable>
      </Modal>

    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  gradient:         { flex: 1 },
  container:        { flex: 1 },

  header:           { padding: 20, paddingTop: 52, paddingBottom: 24 },
  headerRow:        { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  headerTitle:      { fontSize: 22, fontWeight: "800", color: "#fff" },
  headerSub:        { fontSize: 14, color: "rgba(255,255,255,0.8)", marginTop: 2 },
  headerBadge:      { width: 40, height: 40, borderRadius: 20, backgroundColor: "rgba(255,255,255,0.9)", alignItems: "center", justifyContent: "center" },

  statusCard:       { margin: 16, borderRadius: 20, padding: 20, borderLeftWidth: 5, flexDirection: "row", justifyContent: "space-between", alignItems: "center", backgroundColor: "rgba(255,255,255,0.55)", borderColor: "rgba(255,255,255,0.7)", borderWidth: 1, overflow: "hidden" },
  statusLeft:       { flex: 1 },
  statusLabel:      { fontSize: 12, color: "#6B7280", marginBottom: 4 },
  statusValue:      { fontSize: 22, fontWeight: "800", textTransform: "capitalize" },
  aiMessage:        { fontSize: 12, color: "#6B7280", marginTop: 8, maxWidth: 200, lineHeight: 18 },
  scoreBadge:       { width: 64, height: 64, borderRadius: 32, alignItems: "center", justifyContent: "center" },
  scoreBadgeText:   { fontSize: 22, fontWeight: "800", color: "#fff" },
  scoreBadgeLabel:  { fontSize: 10, color: "#fff" },

  chartHeader:      { paddingHorizontal: 16, marginBottom: 4 },
  sectionTitle:     { fontSize: 16, fontWeight: "700", color: "#1A1A2E" },
  tapHint:          { fontSize: 12, color: "#E91E8C", marginTop: 2, opacity: 0.8 },

  weekNav:          { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 16, marginBottom: 10 },
  weekNavBtn:       { padding: 6 },
  weekNavBtnDisabled: { opacity: 0.3 },
  weekLabel:        { fontSize: 14, fontWeight: "700", color: "#1A1A2E" },

  chartCard:        { marginHorizontal: 16, borderRadius: 20, padding: 16, backgroundColor: "rgba(255,255,255,0.6)", borderWidth: 1, borderColor: "rgba(255,255,255,0.75)", marginBottom: 4 },
  chartRow:         { flexDirection: "row", alignItems: "center" },
  yAxis:            { height: 170, justifyContent: "space-between", paddingVertical: 8, marginRight: 4 },
  yLabel:           { fontSize: 10, fontWeight: "700" },

  legend:           { flexDirection: "row", justifyContent: "center", gap: 16, marginTop: 10 },
  legendItem:       { flexDirection: "row", alignItems: "center", gap: 5 },
  legendDot:        { width: 10, height: 10, borderRadius: 5 },
  legendText:       { fontSize: 12, color: "#6B7280", fontWeight: "600" },

  demoNote:         { fontSize: 11, color: "#FF9800", textAlign: "center", marginTop: 8 },

  alertBtnWrapper:  { marginHorizontal: 16, marginBottom: 12, marginTop: 12, borderRadius: 16, overflow: "hidden" },
  alertBtn:         { padding: 18, alignItems: "center", flexDirection: "row", justifyContent: "center", borderRadius: 16 },
  alertBtnText:     { color: "#fff", fontWeight: "700", fontSize: 16 },

  refreshBtn:       { marginHorizontal: 16, marginBottom: 40, marginTop: 12, borderWidth: 2, borderColor: "#E91E8C", borderRadius: 16, padding: 14, alignItems: "center", backgroundColor: "rgba(255,255,255,0.5)" },
  refreshRow:       { flexDirection: "row", alignItems: "center" },
  refreshBtnText:   { color: "#E91E8C", fontWeight: "700" },

  modalOverlay:     { flex: 1, backgroundColor: "rgba(0,0,0,0.45)", justifyContent: "flex-end" },
  modalSheet:       { backgroundColor: "#FFF5F8", borderTopLeftRadius: 28, borderTopRightRadius: 28, padding: 20, paddingBottom: 36 },
  dragHandle:       { width: 40, height: 4, borderRadius: 2, backgroundColor: "#D1D5DB", alignSelf: "center", marginBottom: 18 },
  modalHeader:      { flexDirection: "row", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 14 },
  modalDay:         { fontSize: 22, fontWeight: "800", color: "#1A1A2E" },
  modalSubtitle:    { fontSize: 12, color: "#6B7280", marginTop: 2 },
  riskPill:         { borderRadius: 12, borderWidth: 1.5, paddingHorizontal: 12, paddingVertical: 6, alignItems: "center" },
  riskPillText:     { fontSize: 12, fontWeight: "700", letterSpacing: 0.5 },
  riskPillScore:    { fontSize: 18, fontWeight: "800", lineHeight: 24 },

  summaryBanner:    { flexDirection: "row", alignItems: "center", backgroundColor: "#F4433618", borderRadius: 10, padding: 10, marginBottom: 14 },
  summaryText:      { fontSize: 13, color: "#F44336", fontWeight: "600", flex: 1 },

  factorRow:        { flexDirection: "row", alignItems: "center", backgroundColor: "rgba(255,255,255,0.7)", borderRadius: 14, padding: 12, marginBottom: 10, borderWidth: 1, borderColor: "rgba(0,0,0,0.05)" },
  factorRowBad:     { borderColor: "#F4433630", backgroundColor: "#FFF5F5" },
  factorIcon:       { width: 40, height: 40, borderRadius: 12, alignItems: "center", justifyContent: "center", marginRight: 12 },
  factorBody:       { flex: 1 },
  factorLabel:      { fontSize: 11, color: "#6B7280", fontWeight: "600", textTransform: "uppercase", letterSpacing: 0.5 },
  factorValue:      { fontSize: 15, fontWeight: "700", marginTop: 1 },
  factorReason:     { fontSize: 12, color: "#6B7280", marginTop: 2, lineHeight: 16 },

  modalClose:       { marginTop: 6, padding: 14, borderRadius: 14, backgroundColor: "rgba(233,30,140,0.1)", alignItems: "center" },
  modalCloseText:   { color: "#E91E8C", fontWeight: "700", fontSize: 15 },

  fab:              { position: "absolute", bottom: 40, right: 20, width: 52, height: 52, borderRadius: 26, backgroundColor: "#E91E8C", alignItems: "center", justifyContent: "center", elevation: 6, shadowColor: "#E91E8C", shadowOpacity: 0.4, shadowRadius: 8, shadowOffset: { width: 0, height: 4 } },

  menuOverlay:      { flex: 1, backgroundColor: "rgba(0,0,0,0.4)", justifyContent: "center", alignItems: "center" },
  menuSheet:        { backgroundColor: "#fff", borderRadius: 20, padding: 20, width: 240 },
  menuTitle:        { fontSize: 14, fontWeight: "700", color: "#6B7280", textAlign: "center", marginBottom: 14, textTransform: "uppercase", letterSpacing: 1 },
  menuItem:         { flexDirection: "row", alignItems: "center", padding: 14, borderRadius: 12, borderWidth: 1.5, marginBottom: 8 },
  menuDot:          { width: 10, height: 10, borderRadius: 5, marginRight: 10 },
  menuItemText:     { fontWeight: "700", fontSize: 15 },
});

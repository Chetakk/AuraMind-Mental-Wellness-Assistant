import React, { useState, useCallback } from "react";
import {
  View, Text, StyleSheet, ScrollView,
  ActivityIndicator, TouchableOpacity, RefreshControl,
} from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { BlurView } from "expo-blur";
import { Ionicons } from "@expo/vector-icons";
import { useFocusEffect } from "@react-navigation/native";
import { getHistory } from "../services/api";

const MOOD_EMOJIS = { 1: "😞", 2: "😔", 3: "😐", 4: "😊", 5: "😄" };
const MOOD_LABELS = { 1: "Terrible", 2: "Bad", 3: "Okay", 4: "Good", 5: "Great" };
const RISK_COLORS = { low: "#4CAF50", moderate: "#FF9800", high: "#F44336" };

function fmt(ts) {
  if (!ts) return "—";
  const d = new Date(ts);
  return d.toLocaleDateString("en-IN", { day: "numeric", month: "short" }) +
    "  " + d.toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" });
}

export default function DetailsScreen() {
  const [data, setData]             = useState(null);
  const [loading, setLoading]       = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError]           = useState(null);

  async function load(isRefresh = false) {
    if (isRefresh) setRefreshing(true); else setLoading(true);
    setError(null);
    try {
      const res = await getHistory();
      setData(res);
    } catch (e) {
      setError(e?.response?.data?.detail ?? e?.message ?? "Unknown error");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }

  useFocusEffect(useCallback(() => { load(); }, []));

  if (loading) {
    return (
      <LinearGradient colors={["#E8F4F8", "#F0EEFF"]} style={styles.centered}>
        <ActivityIndicator size="large" color="#4ECDC4" />
      </LinearGradient>
    );
  }

  const sensors       = data?.sensor_logs   ?? [];
  const moods         = data?.mood_logs     ?? [];
  const interventions = data?.interventions ?? [];

  return (
    <LinearGradient colors={["#E8F4F8", "#F0EEFF"]} style={styles.gradient}>
      <ScrollView
        contentContainerStyle={styles.container}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={() => load(true)} tintColor="#4ECDC4" />
        }
      >

        {/* Header */}
        <BlurView intensity={60} tint="light" style={styles.headerCard}>
          <Ionicons name="server-outline" size={24} color="#4ECDC4" style={{ marginBottom: 6 }} />
          <Text style={styles.headerTitle}>My Shared Data</Text>
          <Text style={styles.headerSub}>Everything you've synced with AuraMind</Text>
        </BlurView>

        {/* ── Sensor Logs ── */}
        <SectionLabel icon="pulse-outline" title="Sensor Logs" />
        {sensors.length === 0 ? (
          <EmptyCard text="No sensor data synced yet" />
        ) : (
          sensors.map((s, i) => (
            <BlurView key={s.id ?? i} intensity={60} tint="light" style={styles.card}>
              <Text style={styles.cardDate}>{fmt(s.timestamp)}</Text>
              <View style={styles.row}>
                <DataChip icon="footsteps-outline" label="Steps"        value={s.steps_per_day?.toLocaleString() ?? "—"} />
                <DataChip icon="moon-outline"      label="Night screen" value={`${s.screen_time_night_mins ?? 0} min`} />
              </View>
              <View style={styles.row}>
                <DataChip icon="bed-outline"      label="Sleep"       value={`${s.sleep_hours ?? 0} h`} />
                <DataChip icon="navigate-outline" label="Diversity"   value={(s.location_diversity ?? 0).toFixed(2)} />
              </View>
            </BlurView>
          ))
        )}

        {/* ── Mood Logs ── */}
        <SectionLabel icon="happy-outline" title="Mood Logs" />
        {moods.length === 0 ? (
          <EmptyCard text="No moods logged yet" />
        ) : (
          moods.map((m, i) => (
            <BlurView key={m.id ?? i} intensity={60} tint="light" style={styles.card}>
              <View style={styles.moodRow}>
                <Text style={styles.moodEmoji}>{MOOD_EMOJIS[m.mood_score] ?? "—"}</Text>
                <View>
                  <Text style={styles.moodLabel}>{MOOD_LABELS[m.mood_score] ?? "Unknown"}</Text>
                  <Text style={styles.cardDate}>{fmt(m.timestamp)}</Text>
                </View>
              </View>
            </BlurView>
          ))
        )}

        {/* ── AI Assessments ── */}
        <SectionLabel icon="analytics-outline" title="AI Assessments" />
        {interventions.length === 0 ? (
          <EmptyCard text="No assessments yet" />
        ) : (
          interventions.map((iv, i) => {
            const col = RISK_COLORS[iv.risk_level] ?? "#6B7280";
            return (
              <BlurView key={iv.id ?? i} intensity={60} tint="light" style={styles.card}>
                <View style={styles.riskHeader}>
                  <View style={[styles.riskBadge, { backgroundColor: col + "22" }]}>
                    <Text style={[styles.riskBadgeText, { color: col }]}>
                      {iv.risk_level?.toUpperCase() ?? "—"}
                    </Text>
                  </View>
                  <Text style={styles.riskScore}>Score: {((iv.risk_score ?? 0) * 100).toFixed(0)}%</Text>
                </View>
                {iv.message ? <Text style={styles.riskMessage}>"{iv.message}"</Text> : null}
                <Text style={[styles.cardDate, { marginTop: 6 }]}>{fmt(iv.timestamp)}</Text>
              </BlurView>
            );
          })
        )}

        <View style={{ height: 30 }} />
      </ScrollView>
    </LinearGradient>
  );
}

function SectionLabel({ icon, title }) {
  return (
    <View style={styles.sectionLabel}>
      <Ionicons name={icon} size={16} color="#A78BFA" />
      <Text style={styles.sectionText}>{title}</Text>
    </View>
  );
}

function DataChip({ icon, label, value }) {
  return (
    <View style={styles.chip}>
      <Ionicons name={icon} size={14} color="#4ECDC4" style={{ marginRight: 4 }} />
      <Text style={styles.chipLabel}>{label}: </Text>
      <Text style={styles.chipValue}>{value}</Text>
    </View>
  );
}

function EmptyCard({ text }) {
  return (
    <BlurView intensity={40} tint="light" style={[styles.card, { alignItems: "center", paddingVertical: 18 }]}>
      <Text style={{ color: "#9CA3AF", fontSize: 13 }}>{text}</Text>
    </BlurView>
  );
}

const styles = StyleSheet.create({
  gradient:      { flex: 1 },
  centered:      { flex: 1, justifyContent: "center", alignItems: "center" },
  container:     { padding: 16, paddingTop: 12, paddingBottom: 100 },

  headerCard:    {
    borderRadius: 20, padding: 20, marginBottom: 20, alignItems: "center",
    backgroundColor: "rgba(255,255,255,0.55)",
    borderWidth: 1, borderColor: "rgba(255,255,255,0.7)", overflow: "hidden",
  },
  headerTitle:   { fontSize: 20, fontWeight: "700", color: "#1A1A2E" },
  headerSub:     { fontSize: 13, color: "#6B7280", marginTop: 4, textAlign: "center" },

  sectionLabel:  { flexDirection: "row", alignItems: "center", gap: 6, marginBottom: 8, marginTop: 4, paddingLeft: 4 },
  sectionText:   { fontSize: 13, fontWeight: "700", color: "#A78BFA", textTransform: "uppercase", letterSpacing: 0.8 },

  card:          {
    borderRadius: 16, padding: 14, marginBottom: 10,
    backgroundColor: "rgba(255,255,255,0.55)",
    borderWidth: 1, borderColor: "rgba(255,255,255,0.7)", overflow: "hidden",
  },
  cardDate:      { fontSize: 11, color: "#9CA3AF", marginBottom: 8 },

  row:           { flexDirection: "row", gap: 8, marginBottom: 6 },
  chip:          {
    flex: 1, flexDirection: "row", alignItems: "center",
    backgroundColor: "rgba(78,205,196,0.08)", borderRadius: 8,
    paddingHorizontal: 8, paddingVertical: 6,
  },
  chipLabel:     { fontSize: 11, color: "#6B7280" },
  chipValue:     { fontSize: 12, fontWeight: "700", color: "#1A1A2E" },

  moodRow:       { flexDirection: "row", alignItems: "center", gap: 14 },
  moodEmoji:     { fontSize: 36 },
  moodLabel:     { fontSize: 16, fontWeight: "700", color: "#1A1A2E" },

  riskHeader:    { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 6 },
  riskBadge:     { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 20 },
  riskBadgeText: { fontSize: 12, fontWeight: "700" },
  riskScore:     { fontSize: 13, fontWeight: "600", color: "#6B7280" },
  riskMessage:   { fontSize: 13, color: "#4B5563", fontStyle: "italic", lineHeight: 18 },
});

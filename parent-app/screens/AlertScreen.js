import React from "react";
import {
  View, Text, StyleSheet, ScrollView,
  TouchableOpacity,
} from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { BlurView } from "expo-blur";
import { Ionicons } from "@expo/vector-icons";
import { STUDENT_NAME } from "../config";

const TIPS = [
  "Plan a movie night or a meal together — face time matters.",
  "Ask open-ended questions, not yes/no ones.",
  "Avoid lecturing; just listen without judgment first.",
  "Suggest a short walk together — physical activity helps mood.",
  "Leave a kind note or message — small gestures are powerful.",
];

const MOOD_LABELS = ["", "Terrible 😞", "Bad 😔", "Okay 😐", "Good 😊", "Great 😄"];

function getRiskFactors(sensor) {
  if (!sensor) return [];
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

export default function AlertScreen({ route, navigation }) {
  const data       = route.params?.data;
  const sensorData = route.params?.sensorData;
  const factors    = getRiskFactors(sensorData);
  const badFactors = factors.filter(f => f.bad);

  return (
    <LinearGradient colors={["#FFF5F5", "#FFF0F7"]} style={styles.gradient}>
      <ScrollView style={styles.container} showsVerticalScrollIndicator={false}>

        {/* Header */}
        <LinearGradient
          colors={["#F44336", "#E91E8C"]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 0 }}
          style={styles.header}
        >
          <Ionicons name="warning" size={48} color="rgba(255,255,255,0.9)" style={{ marginBottom: 8 }} />
          <Text style={styles.headerTitle}>High Risk Alert</Text>
          <Text style={styles.headerSub}>
            {STUDENT_NAME} may need your attention today
          </Text>
        </LinearGradient>

        {/* AI Message */}
        {data?.message && (
          <BlurView intensity={60} tint="light" style={styles.aiCard}>
            <View style={styles.aiCardAccent} />
            <View style={styles.aiCardBody}>
              <Text style={styles.aiCardTitle}>AI RECOMMENDATION</Text>
              <Text style={styles.aiCardText}>{data.message}</Text>
            </View>
          </BlurView>
        )}

        {/* Risk Details */}
        <BlurView intensity={60} tint="light" style={styles.detailsCard}>
          <Text style={styles.detailsTitle}>Risk Details</Text>
          <DetailRow label="Risk Score" value={`${Math.round((data?.risk_score ?? 0.8) * 100)}%`} />
          <DetailRow label="Risk Level" value={(data?.risk_level ?? "high").toUpperCase()} />
          <DetailRow
            label="Triggered at"
            value={data?.timestamp ? new Date(data.timestamp).toLocaleString() : "Just now"}
          />
        </BlurView>

        {/* Why Risk Was High — sensor breakdown */}
        {factors.length > 0 && (
          <>
            <Text style={styles.sectionTitle}>Why Risk Was High</Text>

            {badFactors.length > 0 && (
              <View style={styles.badSummaryBanner}>
                <Ionicons name="alert-circle" size={16} color="#F44336" style={{ marginRight: 6 }} />
                <Text style={styles.badSummaryText}>
                  {badFactors.length} factor{badFactors.length > 1 ? "s" : ""} triggered this alert
                </Text>
              </View>
            )}

            {factors.map((f, i) => (
              <BlurView key={i} intensity={40} tint="light"
                style={[styles.factorCard, f.bad && styles.factorCardBad]}
              >
                <View style={[styles.factorIcon, { backgroundColor: (f.bad ? "#F44336" : "#4CAF50") + "18" }]}>
                  <Ionicons name={f.icon} size={22} color={f.bad ? "#F44336" : "#4CAF50"} />
                </View>
                <View style={styles.factorBody}>
                  <Text style={styles.factorLabel}>{f.label}</Text>
                  <Text style={[styles.factorValue, { color: f.bad ? "#F44336" : "#1A1A2E" }]}>
                    {f.value}
                  </Text>
                  <Text style={styles.factorReason}>{f.reason}</Text>
                </View>
                <Ionicons
                  name={f.bad ? "close-circle" : "checkmark-circle"}
                  size={24}
                  color={f.bad ? "#F44336" : "#4CAF50"}
                />
              </BlurView>
            ))}
          </>
        )}

        {/* Parenting Tips */}
        <Text style={styles.tipsTitle}>Parenting Tips for Today</Text>
        {TIPS.map((tip, i) => (
          <BlurView key={i} intensity={50} tint="light" style={styles.tipCard}>
            <LinearGradient
              colors={["#F44336", "#E91E8C"]}
              style={styles.tipNumber}
            >
              <Text style={styles.tipNumberText}>{i + 1}</Text>
            </LinearGradient>
            <Text style={styles.tipText}>{tip}</Text>
          </BlurView>
        ))}

        <TouchableOpacity style={styles.backBtn} onPress={() => navigation.goBack()} activeOpacity={0.8}>
          <Ionicons name="arrow-back-outline" size={18} color="#E91E8C" style={{ marginRight: 6 }} />
          <Text style={styles.backBtnText}>Back to Dashboard</Text>
        </TouchableOpacity>

      </ScrollView>
    </LinearGradient>
  );
}

function DetailRow({ label, value }) {
  return (
    <View style={styles.detailRow}>
      <Text style={styles.detailLabel}>{label}</Text>
      <Text style={styles.detailValue}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  gradient:       { flex: 1 },
  container:      { flex: 1 },

  header:         { padding: 32, paddingTop: 52, alignItems: "center" },
  headerTitle:    { fontSize: 24, fontWeight: "800", color: "#fff" },
  headerSub:      { fontSize: 14, color: "rgba(255,255,255,0.85)", marginTop: 4, textAlign: "center" },

  aiCard:         {
    margin: 16, borderRadius: 20, flexDirection: "row",
    overflow: "hidden",
    backgroundColor: "rgba(255,255,255,0.55)",
    borderWidth: 1, borderColor: "rgba(255,255,255,0.7)",
  },
  aiCardAccent:   { width: 5, backgroundColor: "#F44336" },
  aiCardBody:     { flex: 1, padding: 18 },
  aiCardTitle:    { fontSize: 11, color: "#F44336", fontWeight: "700", marginBottom: 8, letterSpacing: 1 },
  aiCardText:     { fontSize: 15, color: "#1A1A2E", lineHeight: 22 },

  detailsCard:    {
    margin: 16, borderRadius: 20, padding: 20,
    backgroundColor: "rgba(255,255,255,0.55)",
    borderWidth: 1, borderColor: "rgba(255,255,255,0.7)",
    overflow: "hidden",
  },
  detailsTitle:   { fontSize: 14, fontWeight: "700", color: "#1A1A2E", marginBottom: 12 },
  detailRow:      {
    flexDirection: "row", justifyContent: "space-between",
    paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: "rgba(0,0,0,0.05)",
  },
  detailLabel:    { fontSize: 13, color: "#6B7280" },
  detailValue:    { fontSize: 13, fontWeight: "700", color: "#E91E8C" },

  sectionTitle:   { fontSize: 16, fontWeight: "700", color: "#1A1A2E", marginLeft: 16, marginBottom: 10 },

  badSummaryBanner: {
    flexDirection: "row", alignItems: "center",
    backgroundColor: "#F4433618", borderRadius: 10,
    padding: 10, marginHorizontal: 16, marginBottom: 10,
  },
  badSummaryText: { fontSize: 13, color: "#F44336", fontWeight: "600", flex: 1 },

  factorCard:     {
    flexDirection: "row", alignItems: "center",
    marginHorizontal: 16, marginBottom: 10,
    borderRadius: 16, padding: 14,
    backgroundColor: "rgba(255,255,255,0.55)",
    borderWidth: 1, borderColor: "rgba(255,255,255,0.7)",
    overflow: "hidden",
  },
  factorCardBad:  {
    borderColor: "#F4433630",
    backgroundColor: "#FFF5F5",
  },
  factorIcon:     {
    width: 44, height: 44, borderRadius: 12,
    alignItems: "center", justifyContent: "center", marginRight: 12,
  },
  factorBody:     { flex: 1 },
  factorLabel:    { fontSize: 11, color: "#6B7280", fontWeight: "600", textTransform: "uppercase", letterSpacing: 0.5 },
  factorValue:    { fontSize: 15, fontWeight: "700", marginTop: 1 },
  factorReason:   { fontSize: 12, color: "#6B7280", marginTop: 2, lineHeight: 16 },

  tipsTitle:      { fontSize: 16, fontWeight: "700", color: "#1A1A2E", marginLeft: 16, marginBottom: 10, marginTop: 6 },
  tipCard:        {
    flexDirection: "row", alignItems: "center", marginHorizontal: 16,
    marginBottom: 10, borderRadius: 16, padding: 14,
    backgroundColor: "rgba(255,255,255,0.55)",
    borderWidth: 1, borderColor: "rgba(255,255,255,0.7)",
    overflow: "hidden",
  },
  tipNumber:      {
    width: 28, height: 28, borderRadius: 14,
    alignItems: "center", justifyContent: "center", marginRight: 12,
  },
  tipNumberText:  { color: "#fff", fontWeight: "700", fontSize: 13 },
  tipText:        { flex: 1, fontSize: 13, color: "#1A1A2E", lineHeight: 20 },

  backBtn:        {
    margin: 16, marginBottom: 48, padding: 16,
    alignItems: "center", flexDirection: "row", justifyContent: "center",
    borderWidth: 2, borderColor: "#E91E8C", borderRadius: 16,
    backgroundColor: "rgba(255,255,255,0.5)",
  },
  backBtnText:    { color: "#E91E8C", fontWeight: "700", fontSize: 15 },
});

import React, { useState } from "react";
import {
  View, Text, StyleSheet, TouchableOpacity,
  ActivityIndicator, Alert,
} from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { BlurView } from "expo-blur";
import { sendSensorData } from "../services/api";
import { collectAllSensors } from "../services/sensors";

const MOODS = [
  { score: 1, emoji: "😞", label: "Terrible" },
  { score: 2, emoji: "😔", label: "Bad" },
  { score: 3, emoji: "😐", label: "Okay" },
  { score: 4, emoji: "😊", label: "Good" },
  { score: 5, emoji: "😄", label: "Great" },
];

export default function MoodScreen({ navigation }) {
  const [selected, setSelected] = useState(null);
  const [loading, setLoading]   = useState(false);

  async function submitMood() {
    if (!selected) return;
    setLoading(true);
    try {
      const { steps, screenNight, sleep, locationDiversity } = await collectAllSensors();
      const result = await sendSensorData({
        steps,
        screenNight,
        sleep:             sleep ?? 7.0,
        locationDiversity,
        mood:              selected,
      });

      if (result.action === "nudge_student" && result.message) {
        Alert.alert("AuraMind 💜", result.message, [
          { text: "Thanks!", onPress: () => navigation.navigate("Home") },
        ]);
      } else {
        Alert.alert("Mood logged!", "Keep it up 🌟", [
          { text: "OK", onPress: () => navigation.navigate("Home") },
        ]);
      }
    } catch {
      Alert.alert("Error", "Couldn't submit. Is the backend running?");
    } finally {
      setLoading(false);
    }
  }

  const selectedMood = MOODS.find((m) => m.score === selected);

  return (
    <LinearGradient colors={["#E8F4F8", "#F0EEFF"]} style={styles.gradient}>
      <View style={styles.container}>

        {/* Header card */}
        <BlurView intensity={60} tint="light" style={styles.headerCard}>
          <Text style={styles.question}>How are you feeling?</Text>
          <Text style={styles.sub}>Tap one emoji — that's all it takes</Text>
        </BlurView>

        {/* Selected mood display */}
        {selected && (
          <View style={styles.selectedDisplay}>
            <Text style={styles.selectedEmoji}>{selectedMood.emoji}</Text>
            <Text style={styles.selectedLabel}>{selectedMood.label}</Text>
          </View>
        )}

        {/* Mood picker */}
        <BlurView intensity={60} tint="light" style={styles.moodCard}>
          <View style={styles.emojiRow}>
            {MOODS.map((m) => (
              <TouchableOpacity
                key={m.score}
                style={[styles.emojiBtn, selected === m.score && styles.emojiBtnSelected]}
                onPress={() => setSelected(m.score)}
                activeOpacity={0.75}
              >
                <Text style={styles.emoji}>{m.emoji}</Text>
                <Text style={[styles.moodLabel, selected === m.score && styles.moodLabelSelected]}>
                  {m.label}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
        </BlurView>

        {/* Submit button */}
        <TouchableOpacity
          style={styles.submitWrapper}
          onPress={submitMood}
          disabled={!selected || loading}
          activeOpacity={0.85}
        >
          <LinearGradient
            colors={selected ? ["#4ECDC4", "#A78BFA"] : ["#ccc", "#ccc"]}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 0 }}
            style={styles.submitBtn}
          >
            {loading
              ? <ActivityIndicator color="#fff" />
              : <Text style={styles.submitBtnText}>Submit Mood</Text>
            }
          </LinearGradient>
        </TouchableOpacity>

      </View>
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  gradient:           { flex: 1 },
  container:          { flex: 1, alignItems: "center", justifyContent: "center", padding: 24, paddingBottom: 80 },

  headerCard:         {
    width: "100%", borderRadius: 20, padding: 24, marginBottom: 28,
    backgroundColor: "rgba(255,255,255,0.55)",
    borderWidth: 1, borderColor: "rgba(255,255,255,0.7)",
    overflow: "hidden", alignItems: "center",
  },
  question:           { fontSize: 24, fontWeight: "700", color: "#1A1A2E", textAlign: "center", marginBottom: 6 },
  sub:                { fontSize: 14, color: "#6B7280", textAlign: "center" },

  selectedDisplay:    { alignItems: "center", marginBottom: 24 },
  selectedEmoji:      { fontSize: 64 },
  selectedLabel:      { fontSize: 18, fontWeight: "700", color: "#4ECDC4", marginTop: 4 },

  moodCard:           {
    width: "100%", borderRadius: 20, padding: 20, marginBottom: 28,
    backgroundColor: "rgba(255,255,255,0.55)",
    borderWidth: 1, borderColor: "rgba(255,255,255,0.7)",
    overflow: "hidden",
  },
  emojiRow:           { flexDirection: "row", justifyContent: "space-between" },
  emojiBtn:           {
    alignItems: "center", paddingVertical: 12, paddingHorizontal: 8,
    borderRadius: 16, borderWidth: 2, borderColor: "transparent",
    backgroundColor: "rgba(255,255,255,0.4)", flex: 1, marginHorizontal: 3,
  },
  emojiBtnSelected:   {
    borderColor: "#4ECDC4",
    backgroundColor: "rgba(78,205,196,0.12)",
  },
  emoji:              { fontSize: 28 },
  moodLabel:          { fontSize: 9, color: "#6B7280", marginTop: 4, textAlign: "center" },
  moodLabelSelected:  { color: "#4ECDC4", fontWeight: "700" },

  submitWrapper:      { width: "100%", borderRadius: 30, overflow: "hidden" },
  submitBtn:          { paddingVertical: 16, alignItems: "center", borderRadius: 30 },
  submitBtnText:      { color: "#fff", fontWeight: "700", fontSize: 16 },
});

import "react-native-gesture-handler";
import React, { useEffect, useRef } from "react";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { NavigationContainer } from "@react-navigation/native";
import { createStackNavigator } from "@react-navigation/stack";
import * as Notifications from "expo-notifications";
import { getStudentAlerts } from "./services/api";

import DashboardScreen from "./screens/DashboardScreen";
import AlertScreen from "./screens/AlertScreen";

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldPlaySound: true,
    shouldSetBadge: true,
  }),
});

const Stack = createStackNavigator();
const POLL_INTERVAL = 15000; // 15 seconds

export default function App() {
  const lastRiskLevel = useRef(null);

  useEffect(() => {
    Notifications.requestPermissionsAsync();

    const poll = setInterval(async () => {
      try {
        const result = await getStudentAlerts();
        const level = result?.latest?.risk_level;
        if (level === "high" && lastRiskLevel.current !== "high") {
          await Notifications.scheduleNotificationAsync({
            content: {
              title: "⚠️ AuraMind Alert",
              body: result.latest.message || "Chetak may need your attention right now.",
              sound: true,
            },
            trigger: null,
          });
        }
        lastRiskLevel.current = level;
      } catch (_) {}
    }, POLL_INTERVAL);

    return () => clearInterval(poll);
  }, []);

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <NavigationContainer>
        <Stack.Navigator screenOptions={{ headerShown: false }}>
          <Stack.Screen name="Dashboard" component={DashboardScreen} />
          <Stack.Screen name="Alert" component={AlertScreen} />
        </Stack.Navigator>
      </NavigationContainer>
    </GestureHandlerRootView>
  );
}

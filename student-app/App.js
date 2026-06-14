import "react-native-gesture-handler";
import React, { useEffect, useRef } from "react";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { NavigationContainer } from "@react-navigation/native";
import { createBottomTabNavigator } from "@react-navigation/bottom-tabs";
import { createStackNavigator } from "@react-navigation/stack";
import { AppState, StyleSheet } from "react-native";
import * as Notifications from "expo-notifications";
import * as Device from "expo-device";
import * as Location from "expo-location";
import { LinearGradient } from "expo-linear-gradient";
import { BlurView } from "expo-blur";
import { Ionicons } from "@expo/vector-icons";
import { recordNightScreenTime } from "./services/sensors";

import HomeScreen from "./screens/HomeScreen";
import MoodScreen from "./screens/MoodScreen";
import DetailsScreen from "./screens/DetailsScreen";

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

const Tab   = createBottomTabNavigator();
const Stack = createStackNavigator();

const tabScreenOptions = {
  tabBarActiveTintColor: "#4ECDC4",
  tabBarInactiveTintColor: "#6B7280",
  tabBarStyle: {
    position: "absolute",
    borderTopWidth: 0,
    elevation: 0,
    backgroundColor: "transparent",
  },
  tabBarBackground: () => (
    <BlurView intensity={80} tint="light" style={StyleSheet.absoluteFill} />
  ),
  headerBackground: () => (
    <LinearGradient
      colors={["#4ECDC4", "#A78BFA"]}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 0 }}
      style={StyleSheet.absoluteFill}
    />
  ),
  headerTintColor: "#fff",
  headerTitleStyle: { fontWeight: "700", fontSize: 18 },
};

function Tabs() {
  return (
    <Tab.Navigator screenOptions={tabScreenOptions}>
      <Tab.Screen
        name="Home"
        component={HomeScreen}
        options={{
          title: "AuraMind",
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="home-outline" size={size} color={color} />
          ),
        }}
      />
      <Tab.Screen
        name="Details"
        component={DetailsScreen}
        options={{
          title: "My Data",
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="server-outline" size={size} color={color} />
          ),
        }}
      />
    </Tab.Navigator>
  );
}

export default function App() {
  const notifListener = useRef();

  useEffect(() => {
    registerForPushNotifications();
    Location.requestForegroundPermissionsAsync();
    notifListener.current = Notifications.addNotificationReceivedListener(
      (n) => console.log("Nudge:", n.request.content.body)
    );
    const appStateSub = AppState.addEventListener("change", recordNightScreenTime);
    return () => {
      notifListener.current?.remove();
      appStateSub.remove();
    };
  }, []);

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <NavigationContainer>
        <Stack.Navigator screenOptions={{ headerShown: false }}>
          <Stack.Screen name="Tabs" component={Tabs} />
          <Stack.Screen
            name="Mood"
            component={MoodScreen}
            options={{
              headerShown: true,
              title: "Log Mood",
              headerBackground: () => (
                <LinearGradient
                  colors={["#4ECDC4", "#A78BFA"]}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 0 }}
                  style={StyleSheet.absoluteFill}
                />
              ),
              headerTintColor: "#fff",
              headerTitleStyle: { fontWeight: "700", fontSize: 18 },
            }}
          />
        </Stack.Navigator>
      </NavigationContainer>
    </GestureHandlerRootView>
  );
}

async function registerForPushNotifications() {
  if (!Device.isDevice) return;
  const { status } = await Notifications.requestPermissionsAsync();
  if (status !== "granted") console.warn("Push permission denied");
}

import React from "react";
import { Text } from "react-native";
import { NavigationContainer } from "@react-navigation/native";
import { createBottomTabNavigator } from "@react-navigation/bottom-tabs";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import Svg, { Path } from "react-native-svg";

import { brand } from "../brand";
import { theme } from "../theme";
import { AssistantScreen } from "../screens/assistant/AssistantScreen";
import { BoardingPassScreen } from "../screens/checkin/BoardingPassScreen";
import { CheckInLookupScreen } from "../screens/checkin/CheckInLookupScreen";
import { SeatSelectScreen } from "../screens/checkin/SeatSelectScreen";
import { ConfirmationScreen } from "../screens/home/ConfirmationScreen";
import { HomeScreen } from "../screens/home/HomeScreen";
import { PassengerScreen } from "../screens/home/PassengerScreen";
import { PaymentScreen } from "../screens/home/PaymentScreen";
import { SearchResultsScreen } from "../screens/home/SearchResultsScreen";
import { SettingsScreen } from "../screens/home/SettingsScreen";
import { MilesDashboardScreen } from "../screens/miles/MilesDashboardScreen";
import { MilesLoginScreen } from "../screens/miles/MilesLoginScreen";
import { RedeemScreen } from "../screens/miles/RedeemScreen";
import { AddTripScreen } from "../screens/trips/AddTripScreen";
import { TripDetailScreen } from "../screens/trips/TripDetailScreen";
import { TripsScreen } from "../screens/trips/TripsScreen";

function TabGlyph({ color, kind }: { color: string; kind: "home" | "trips" | "checkin" | "miles" | "assistant" }) {
  const paths: Record<typeof kind, string> = {
    home: "M3 11 12 3l9 8v9h-6v-6H9v6H3z",
    trips: "M3 6h13a2 2 0 0 1 2 2v3H5V8a2 2 0 0 1 2-2Zm2 7h13v3a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2zM18 8h2l1 2v2h-3z",
    checkin: "M3 7h18v4H3zm0 6h18v4H3zM6 9h4v1H6zm8 6h4v1h-4z",
    miles: "M12 3 4 8l8 13 8-13zm0 4 2.8 4.5H9.2z",
    assistant: "M4 5h16v11H8l-4 3z",
  };
  return (
    <Svg width={16} height={16} viewBox="0 0 24 24">
      <Path d={paths[kind]} fill={color} />
    </Svg>
  );
}

const HomeStack = createNativeStackNavigator();
const TripsStack = createNativeStackNavigator();
const CheckInStack = createNativeStackNavigator();
const MilesStack = createNativeStackNavigator();
const AssistantStack = createNativeStackNavigator();
const Tabs = createBottomTabNavigator();

function HomeStackScreen() {
  return (
    <HomeStack.Navigator>
      <HomeStack.Screen name="HomeScreen" component={HomeScreen} options={{ title: "Home" }} />
      <HomeStack.Screen name="SearchResults" component={SearchResultsScreen} options={{ title: "Flights" }} />
      <HomeStack.Screen name="Passenger" component={PassengerScreen} options={{ title: "Passengers" }} />
      <HomeStack.Screen name="Payment" component={PaymentScreen} options={{ title: "Payment" }} />
      <HomeStack.Screen name="Confirmation" component={ConfirmationScreen} options={{ title: "Confirmation" }} />
      <HomeStack.Screen name="Settings" component={SettingsScreen} options={{ title: "Settings" }} />
    </HomeStack.Navigator>
  );
}

function TripsStackScreen() {
  return (
    <TripsStack.Navigator>
      <TripsStack.Screen name="TripsScreen" component={TripsScreen} options={{ title: "Trips" }} />
      <TripsStack.Screen name="AddTrip" component={AddTripScreen} options={{ title: "Add trip" }} />
      <TripsStack.Screen name="TripDetail" component={TripDetailScreen} options={{ title: "Trip details" }} />
    </TripsStack.Navigator>
  );
}

function CheckInStackScreen() {
  return (
    <CheckInStack.Navigator>
      <CheckInStack.Screen name="CheckInLookup" component={CheckInLookupScreen} options={{ title: "Check-in" }} />
      <CheckInStack.Screen name="SeatSelect" component={SeatSelectScreen} options={{ title: "Seat map" }} />
      <CheckInStack.Screen name="BoardingPass" component={BoardingPassScreen} options={{ title: "Boarding pass" }} />
    </CheckInStack.Navigator>
  );
}

function MilesStackScreen() {
  return (
    <MilesStack.Navigator>
      <MilesStack.Screen name="MilesDashboard" component={MilesDashboardScreen} options={{ title: brand.loyaltyName }} />
      <MilesStack.Screen name="MilesLogin" component={MilesLoginScreen} options={{ title: "Login" }} />
      <MilesStack.Screen name="Redeem" component={RedeemScreen} options={{ title: "Redeem" }} />
    </MilesStack.Navigator>
  );
}

function AssistantStackScreen() {
  return (
    <AssistantStack.Navigator>
      <AssistantStack.Screen name="AssistantMain" component={AssistantScreen} options={{ title: brand.assistantName }} />
    </AssistantStack.Navigator>
  );
}

export function RootTabs() {
  return (
    <NavigationContainer>
      <Tabs.Navigator
        screenOptions={{
          tabBarActiveTintColor: brand.colors.accent,
          tabBarInactiveTintColor: "#ffffff99",
          tabBarStyle: { backgroundColor: brand.colors.primary, borderTopColor: brand.colors.primaryDark },
          headerStyle: { backgroundColor: theme.colors.surface },
          headerTintColor: theme.colors.primary,
          tabBarLabelStyle: { fontSize: 11 },
        }}
      >
        <Tabs.Screen
          name="Home"
          component={HomeStackScreen}
          options={{
            headerShown: false,
            tabBarLabel: ({ color }) => <Text style={{ color }}>Home</Text>,
            tabBarIcon: ({ color }) => <TabGlyph color={color} kind="home" />,
          }}
        />
        <Tabs.Screen
          name="Trips"
          component={TripsStackScreen}
          options={{
            headerShown: false,
            tabBarLabel: ({ color }) => <Text style={{ color }}>Trips</Text>,
            tabBarIcon: ({ color }) => <TabGlyph color={color} kind="trips" />,
          }}
        />
        <Tabs.Screen
          name="Check-in"
          component={CheckInStackScreen}
          options={{
            headerShown: false,
            tabBarLabel: ({ color }) => <Text style={{ color }}>Check-in</Text>,
            tabBarIcon: ({ color }) => <TabGlyph color={color} kind="checkin" />,
          }}
        />
        <Tabs.Screen
          name="StraitsMiles"
          component={MilesStackScreen}
          options={{
            headerShown: false,
            tabBarLabel: ({ color }) => <Text style={{ color }}>StraitsMiles</Text>,
            tabBarIcon: ({ color }) => <TabGlyph color={color} kind="miles" />,
          }}
        />
        <Tabs.Screen
          name="Assistant"
          component={AssistantStackScreen}
          options={{
            headerShown: false,
            tabBarLabel: ({ color }) => <Text style={{ color }}>Assistant</Text>,
            tabBarIcon: ({ color }) => <TabGlyph color={color} kind="assistant" />,
          }}
        />
      </Tabs.Navigator>
    </NavigationContainer>
  );
}

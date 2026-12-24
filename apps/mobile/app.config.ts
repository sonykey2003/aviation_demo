import type { ExpoConfig } from "expo/config";

const config: ExpoConfig = {
  name: "Straits Air",
  slug: "straits-air",
  scheme: "straitsair",
  version: "1.0.0",
  primaryColor: "#0B1F4B",
  orientation: "portrait",
  icon: "./assets/icon.png",
  userInterfaceStyle: "light",
  ios: {
    supportsTablet: true,
    bundleIdentifier: "com.example.straitsair",
  },
  android: {
    package: "com.example.straitsair",
    adaptiveIcon: {
      backgroundColor: "#E8EDF7",
      foregroundImage: "./assets/android-icon-foreground.png",
      backgroundImage: "./assets/android-icon-background.png",
      monochromeImage: "./assets/android-icon-monochrome.png",
    },
    predictiveBackGestureEnabled: false,
  },
  web: {
    favicon: "./assets/favicon.png",
  },
  extra: {},
};

export default config;

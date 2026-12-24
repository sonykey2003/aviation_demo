import { Platform } from "react-native";

import { brand } from "./brand";

export const theme = {
  colors: brand.colors,
  spacing: {
    xs: 4,
    sm: 8,
    md: 12,
    lg: 16,
    xl: 24,
    xxl: 32,
  },
  radius: {
    sm: 4,
    md: 8,
    lg: 12,
  },
  typography: {
    body: Platform.select({ ios: "System", android: "sans-serif", default: "sans-serif" }),
    display: Platform.select({ ios: "Georgia", android: "serif", default: "serif" }),
    size: {
      xs: 12,
      sm: 14,
      md: 16,
      lg: 20,
      xl: 28,
    },
  },
} as const;

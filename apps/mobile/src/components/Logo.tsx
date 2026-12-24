import React from "react";
import { Text, View } from "react-native";
import Svg, { Path } from "react-native-svg";

import { brand } from "../brand";
import { theme } from "../theme";

export function Logo() {
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
      <Svg width={28} height={28} viewBox="0 0 64 64" accessibilityLabel="Straits Air logo">
        <Path d="M7 39c15-4 23-19 41-17-10 5-15 13-27 17 10-1 16 1 24 6-14 3-27 1-38-6z" fill={brand.colors.accent} />
      </Svg>
      <Text style={{ color: theme.colors.primary, fontFamily: theme.typography.display, letterSpacing: 1.5 }}>
        {brand.wordmark}
      </Text>
    </View>
  );
}

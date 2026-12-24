import React from "react";
import { Image, Text, View } from "react-native";

/** Mark, "onesa" and a small product name, announced once as "Onesa Factory". */
export default function BrandLockup({
  colors,
  size = 26,
}: {
  colors: { text: string; brandSoft: string };
  size?: number;
}) {
  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel="Onesa Factory"
      style={{ flexDirection: "row", alignItems: "center", gap: size * 0.32 }}
    >
      <Image
        source={require("../assets/lockup-mark.png")}
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        style={{ width: size, height: size }}
      />
      <Text
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        maxFontSizeMultiplier={1.25}
        numberOfLines={1}
      >
        <Text
          style={{
            color: colors.text,
            fontSize: size,
            fontWeight: "800",
            letterSpacing: -0.03 * size,
          }}
        >
          onesa
        </Text>
        <Text
          style={{
            color: colors.brandSoft,
            fontSize: Math.max(12, size * 0.43),
            fontWeight: "400",
          }}
        >
          {"  "}factory
        </Text>
      </Text>
    </View>
  );
}

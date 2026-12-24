import React, { type ReactNode } from "react";
import {
  Pressable,
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type TextStyle,
} from "react-native";
import type { Palette } from "./theme";

export const styles = StyleSheet.create({
  title: {
    fontSize: 30,
    lineHeight: 36,
    fontWeight: "800",
    letterSpacing: -0.7,
  },
  h2: { fontSize: 20, lineHeight: 26, fontWeight: "700", letterSpacing: -0.3 },
  h3: { fontSize: 17, lineHeight: 23, fontWeight: "700", letterSpacing: -0.1 },
  body: { fontSize: 16, lineHeight: 23 },
  small: { fontSize: 14, lineHeight: 20 },
  card: { borderWidth: 1, borderRadius: 18, padding: 18, gap: 12 },
  row: {
    borderWidth: 1,
    borderRadius: 18,
    padding: 18,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  grow: { flex: 1, minWidth: 0, gap: 4 },
  button: {
    minHeight: 52,
    paddingHorizontal: 22,
    paddingVertical: 13,
    borderRadius: 26,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  buttonText: { fontSize: 16, fontWeight: "700", textAlign: "center" },
  back: {
    minHeight: 50,
    alignSelf: "flex-start",
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  chevron: { width: 9, height: 9, borderTopWidth: 2, borderRightWidth: 2 },
  notice: { borderWidth: 1, borderLeftWidth: 4, borderRadius: 14, padding: 14 },
  input: {
    minHeight: 112,
    borderWidth: 1,
    borderRadius: 14,
    padding: 14,
    fontSize: 16,
    lineHeight: 23,
    textAlignVertical: "top",
  },
  tabs: { flexDirection: "row", borderTopWidth: 1, paddingHorizontal: 8 },
  tab: {
    flex: 1,
    minHeight: 60,
    paddingVertical: 8,
    alignItems: "center",
    justifyContent: "center",
    gap: 5,
  },
  tabText: { fontSize: 13, fontWeight: "700", textAlign: "center" },
});

type Common = { colors: Palette; children: ReactNode };

export function Body({
  colors,
  children,
  muted = false,
  small = false,
  style,
}: Common & {
  muted?: boolean;
  small?: boolean;
  style?: StyleProp<TextStyle>;
}) {
  return (
    <Text
      style={[
        small ? styles.small : styles.body,
        { color: muted ? colors.muted : colors.text },
        style,
      ]}
    >
      {children}
    </Text>
  );
}

export function Heading({
  colors,
  children,
  level = "h2",
}: Common & { level?: "title" | "h2" | "h3" }) {
  return (
    <Text
      accessibilityRole="header"
      style={[styles[level], { color: colors.text }]}
    >
      {children}
    </Text>
  );
}

export function Card({ colors, children }: Common) {
  return (
    <View
      style={[
        styles.card,
        { backgroundColor: colors.surface, borderColor: colors.border },
      ]}
    >
      {children}
    </View>
  );
}

export function ActionButton({
  colors,
  children,
  onPress,
  secondary = false,
  disabled = false,
}: Common & { onPress: () => void; secondary?: boolean; disabled?: boolean }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        {
          backgroundColor: secondary ? colors.surface : colors.brand,
          borderColor: secondary ? colors.border : colors.brand,
          opacity: disabled ? 0.5 : pressed ? 0.8 : 1,
        },
      ]}
    >
      <Text
        style={[
          styles.buttonText,
          { color: secondary ? colors.text : colors.onBrand },
        ]}
      >
        {children}
      </Text>
    </Pressable>
  );
}

function Chevron({ color, back = false }: { color: string; back?: boolean }) {
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[
        styles.chevron,
        {
          borderColor: color,
          transform: [{ rotate: back ? "-135deg" : "45deg" }],
        },
      ]}
    />
  );
}

/** A record that opens its own screen. */
export function RecordRow({
  colors,
  title,
  note,
  onPress,
}: {
  colors: Palette;
  title: string;
  note: string;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [
        styles.row,
        {
          backgroundColor: colors.surface,
          borderColor: colors.border,
          opacity: pressed ? 0.75 : 1,
        },
      ]}
    >
      <View style={styles.grow}>
        <Text style={[styles.h3, { color: colors.text }]}>{title}</Text>
        <Body colors={colors} muted small>
          {note}
        </Body>
      </View>
      <Chevron color={colors.muted} />
    </Pressable>
  );
}

export function BackLink({
  colors,
  children,
  onPress,
}: Common & { onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [styles.back, pressed && { opacity: 0.6 }]}
    >
      <Chevron back color={colors.brandSoft} />
      <Text style={[styles.buttonText, { color: colors.brandSoft }]}>
        {children}
      </Text>
    </Pressable>
  );
}

export function Notice({ colors, children }: Common) {
  return (
    <View
      style={[
        styles.notice,
        {
          backgroundColor: colors.surface,
          borderColor: colors.border,
          borderLeftColor: colors.brand,
        },
      ]}
    >
      <Text
        accessibilityLiveRegion="polite"
        style={[styles.body, { color: colors.text }]}
      >
        {children}
      </Text>
    </View>
  );
}

export type Tab = "actions" | "telemetry" | "account";
const tabs: { key: Tab; label: string }[] = [
  { key: "actions", label: "Actions" },
  { key: "telemetry", label: "Telemetry" },
  { key: "account", label: "Account" },
];

function TabIcon({ name, color }: { name: Tab; color: string }) {
  if (name === "actions")
    return (
      <View
        style={{
          width: 22,
          height: 22,
          borderWidth: 2,
          borderRadius: 6,
          borderColor: color,
          alignItems: "center",
        }}
      >
        <View
          style={{
            width: 6,
            height: 10,
            marginTop: 2,
            borderRightWidth: 2,
            borderBottomWidth: 2,
            borderColor: color,
            transform: [{ rotate: "45deg" }],
          }}
        />
      </View>
    );
  if (name === "telemetry")
    return (
      <View
        style={{
          height: 22,
          flexDirection: "row",
          alignItems: "flex-end",
          gap: 3,
        }}
      >
        {[9, 20, 14].map((height) => (
          <View
            key={height}
            style={{
              width: 5,
              height,
              borderRadius: 2,
              backgroundColor: color,
            }}
          />
        ))}
      </View>
    );
  return (
    <View style={{ height: 22, alignItems: "center", gap: 2 }}>
      <View
        style={{
          width: 9,
          height: 9,
          borderRadius: 5,
          backgroundColor: color,
        }}
      />
      <View
        style={{
          width: 20,
          height: 10,
          borderTopLeftRadius: 10,
          borderTopRightRadius: 10,
          backgroundColor: color,
        }}
      />
    </View>
  );
}

export function TabBar({
  colors,
  current,
  onSelect,
}: {
  colors: Palette;
  current: Tab;
  onSelect: (tab: Tab) => void;
}) {
  return (
    <View
      accessibilityRole="tablist"
      style={[
        styles.tabs,
        { backgroundColor: colors.surface, borderColor: colors.border },
      ]}
    >
      {tabs.map(({ key, label }) => {
        const selected = key === current;
        const color = selected ? colors.brandSoft : colors.muted;
        return (
          <Pressable
            key={key}
            accessibilityRole="tab"
            accessibilityLabel={label}
            accessibilityState={{ selected }}
            onPress={() => onSelect(key)}
            style={styles.tab}
          >
            <TabIcon name={key} color={color} />
            <Text
              numberOfLines={1}
              maxFontSizeMultiplier={1.3}
              style={[styles.tabText, { color }]}
            >
              {label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

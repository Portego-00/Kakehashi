import { MenuView } from "@expo/ui/community/menu";
import { Ionicons } from "@expo/vector-icons";
import React from "react";
import { StyleSheet, Text, View } from "react-native";

import type { BunproAnalyticsMode } from "../../utils/bunproAnalytics";
import { useTheme } from "../../utils/theme";

export type AnalyticsSource = "wanikani" | BunproAnalyticsMode;

const choices = [
  { id: "wanikani", title: "WaniKani" },
  { id: "all", title: "Bunpro · All" },
  { id: "grammar", title: "Bunpro · Grammar" },
  { id: "vocab", title: "Bunpro · Vocabulary" },
] as const;

type Props = {
  source: AnalyticsSource;
  onChange: (source: AnalyticsSource) => void;
};

export default function AnalyticsSourceMenu({ source, onChange }: Props) {
  const { theme } = useTheme();
  const selection = choices.find(choice => choice.id === source)?.title;

  return (
    <MenuView
      testID="analytics-source-menu"
      colorScheme={theme.isDark ? "dark" : "light"}
      actions={choices.map(choice => ({
        ...choice,
        state: choice.id === source ? "on" : "off",
      }))}
      onPressAction={({ nativeEvent: { event } }) => {
        const choice = choices.find(item => item.id === event);
        if (choice) onChange(choice.id);
      }}
    >
      <View
        accessible
        accessibilityRole="button"
        accessibilityLabel="Analytics source"
        accessibilityValue={{ text: selection }}
        style={styles.header}
      >
        <Text style={[styles.title, { color: theme.headerText }]}>Analytics</Text>
        <View style={styles.selection}>
          <Text style={[styles.label, { color: theme.headerText }]}>{selection}</Text>
          <Ionicons name="chevron-down" size={14} color={theme.headerText} />
        </View>
      </View>
    </MenuView>
  );
}

const styles = StyleSheet.create({
  header: { minHeight: 44, justifyContent: "center", gap: 4 },
  title: { fontSize: 24, fontWeight: "bold" },
  selection: { flexDirection: "row", alignItems: "center", gap: 4 },
  label: { fontSize: 14, fontWeight: "500", flexShrink: 1 },
});

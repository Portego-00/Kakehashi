import React from "react";
import { StyleSheet, Switch, Text, View } from "react-native";
import { SettingsRowIcon } from "../../../ui/settings/settings-row-icon";
import { SettingsLabel } from "../../../ui/settings/settings-search";
import { useSettingsStore } from "../../../utils/store";
import { useTheme } from "../../../utils/theme";

export function TypingBeforeBurnSetting() {
  const { theme } = useTheme();
  const enabled = useSettingsStore((state) => state.requireTypingBeforeBurn);
  const setEnabled = useSettingsStore((state) => state.setRequireTypingBeforeBurn);
  const label = "Require typing before burn";
  return (
    <View style={[styles.row, { borderBottomColor: theme.border }]}>
      <SettingsRowIcon setting="typing-before-burn" color={theme.primary} />
      <View style={styles.copy}>
        <SettingsLabel style={[styles.label, { color: theme.textColor }]}>{label}</SettingsLabel>
        <Text style={[styles.description, { color: theme.textSecondary }]}>
          Type each answer for Enlightened items in WaniKani reviews, even when Anki cards are grouped.
        </Text>
      </View>
      <Switch
        accessibilityLabel={label}
        value={enabled}
        onValueChange={setEnabled}
        trackColor={{ false: "#767577", true: theme.primary }}
        thumbColor="#f4f3f4"
      />
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", paddingHorizontal: 16, paddingVertical: 12, borderBottomWidth: StyleSheet.hairlineWidth },
  copy: { flex: 1, marginRight: 12 },
  label: { fontSize: 15, fontWeight: "600" },
  description: { fontSize: 13, marginTop: 2, lineHeight: 18 },
});

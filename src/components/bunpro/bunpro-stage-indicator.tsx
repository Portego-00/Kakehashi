import { Ionicons } from "@expo/vector-icons";
import React from "react";
import { StyleSheet, Text, View } from "react-native";
import type { BunproProgression } from "../../utils/bunpro-progression";
import { useSettingsStore } from "../../utils/store";
import { useTheme } from "../../utils/theme";
import { BunproStageIcon } from "./bunpro-stage-icon";

type Props = {
  progression?: BunproProgression | null;
  stage?: string;
  level?: string;
  overlay?: boolean;
};

/** The saved stage briefly takes the current stage's place, outside the scrolling prompt. */
export function BunproStageIndicator({ progression, stage, level, overlay }: Props) {
  const { theme, isDark } = useTheme();
  const mode = useSettingsStore((state) => state.srsProgressionCardDisplayMode);
  const change = mode !== "hidden" && progression?.to ? progression : null;
  if (!change && !stage && !level) return null;
  const color =
    change?.direction === "up"
      ? isDark
        ? "#79dfa8"
        : "#017b37"
      : change?.direction === "down"
        ? theme.error
        : theme.textSecondary;
  const description = change
    ? [change.title, change.from, change.to, change.nextReview && `Next review ${change.nextReview}`]
        .filter(Boolean)
        .join(", ")
    : [level, stage && `SRS stage: ${stage}`].filter(Boolean).join(", ");
  return (
    <View
      accessible
      accessibilityLabel={description}
      accessibilityLiveRegion="polite"
      testID="bunpro-stage-indicator"
      style={[
        styles.row,
        overlay && { backgroundColor: theme.cardBackground, borderRadius: 12, paddingHorizontal: 9 },
      ]}
    >
      {change && mode !== "compact" ? (
        <Text numberOfLines={1} maxFontSizeMultiplier={1.5} style={[styles.caption, { color }]}>
          {change.title}
        </Text>
      ) : null}
      {!change && level ? <Text numberOfLines={1} maxFontSizeMultiplier={1.5} style={[styles.label, { color, flexShrink: 0 }]}>{level}</Text> : null}
      {!change && level && stage ? (
        <View testID="bunpro-level-divider" style={[styles.divider, { backgroundColor: color }]} />
      ) : null}
      {change || stage ? (
        <>
          {change?.direction === "up" || change?.direction === "down" ? (
            <Ionicons name={change.direction === "up" ? "arrow-up" : "arrow-down"} color={color} size={16} />
          ) : (
            <BunproStageIcon color={color} size={15} />
          )}
          <Text numberOfLines={1} adjustsFontSizeToFit maxFontSizeMultiplier={1.5} style={[styles.label, { color }]}>
            {change?.to ?? stage}
          </Text>
        </>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: 5, maxWidth: "100%", minHeight: 26, flexShrink: 1 },
  caption: { fontSize: 13, flexShrink: 2, maxWidth: 100 },
  divider: { width: 1, height: 14, marginHorizontal: 5, opacity: 0.45 },
  label: { fontSize: 14, fontWeight: "600", flexShrink: 1 },
});

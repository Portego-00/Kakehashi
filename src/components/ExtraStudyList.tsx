import { Ionicons } from "@expo/vector-icons";
import React from "react";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";
import {
  groupExtraStudyModes,
  type ExtraStudyModeDefinition,
  type ExtraStudyModeId,
  type StudySection,
} from "../utils/extraStudyModes";
import {
  getRecentLessonsWindowSubtitle,
  type RecentLessonsWindow,
} from "../utils/recentLessonsWindow";
import { withAlpha } from "../utils/subjectColors";
import { useTheme } from "../utils/theme";

const colors: Record<StudySection, { light: string; dark: string }> = {
  Vocabulary: { light: "#AD215F", dark: "#FF93C7" },
  Kanji: { light: "#7041C3", dark: "#C1A8FF" },
  Listening: { light: "#1167B4", dark: "#87C6FF" },
  Sentences: { light: "#097364", dark: "#74DAC3" },
  "Review & tests": { light: "#A35106", dark: "#FFC073" },
  "Word games": { light: "#454BB3", dark: "#ADAFFF" },
  "Custom study": { light: "#475B71", dark: "#B4CFE6" },
};

type Props = {
  modes: ExtraStudyModeDefinition[];
  activeModes: ExtraStudyModeId[];
  recentLessonsWindow: RecentLessonsWindow;
  recentLessonCount: number;
  onPress: (mode: ExtraStudyModeDefinition) => void;
};

export default function ExtraStudyList({
  modes,
  activeModes,
  recentLessonsWindow,
  recentLessonCount,
  onPress,
}: Props) {
  const { theme } = useTheme();
  return (
    <View style={styles.sections}>
      {groupExtraStudyModes(modes).map(({ section, modes: rows }) => {
        const color = colors[section][theme.isDark ? "dark" : "light"];
        const tint = withAlpha(color, 0.11);
        return (
          <View key={section}>
            <Text
              accessibilityRole="header"
              style={[styles.heading, { color }]}
            >
              {section}
            </Text>
            <View
              style={[
                styles.group,
                {
                  backgroundColor: theme.cardBackground,
                  borderColor: theme.border,
                },
              ]}
            >
              {rows.map((mode, index) => {
                const { id, tab } = mode;
                const recent = id === "recent-lessons";
                const subtitle = recent
                  ? getRecentLessonsWindowSubtitle(recentLessonsWindow)
                  : tab.subtitle;
                const badge = activeModes.includes(id)
                  ? "Resume"
                  : recent && recentLessonCount > 0
                    ? String(recentLessonCount)
                    : undefined;
                return (
                  <TouchableOpacity
                    key={id}
                    accessibilityRole="button"
                    accessibilityLabel={tab.title}
                    accessibilityHint={
                      badge ? `${badge}. ${subtitle}` : subtitle
                    }
                    style={styles.row}
                    onPress={() => onPress(mode)}
                  >
                    <View style={[styles.symbol, { backgroundColor: tint }]}>
                      {tab.iconText ? (
                        <Text
                          style={[styles.glyph, { color }]}
                          maxFontSizeMultiplier={1.3}
                        >
                          {tab.iconText}
                        </Text>
                      ) : (
                        <Ionicons
                          name={tab.icon ?? mode.icon}
                          size={22}
                          color={color}
                        />
                      )}
                    </View>
                    <View
                      style={[
                        styles.content,
                        index > 0 && styles.separator,
                        { borderColor: theme.border },
                      ]}
                    >
                      <View style={styles.copy}>
                        <Text
                          style={[styles.title, { color: theme.textColor }]}
                        >
                          {tab.title}
                        </Text>
                        <Text
                          style={[
                            styles.subtitle,
                            { color: theme.textSecondary },
                          ]}
                        >
                          {subtitle}
                        </Text>
                      </View>
                      {badge && (
                        <Text
                          style={[
                            styles.badge,
                            { color, backgroundColor: tint },
                          ]}
                        >
                          {badge}
                        </Text>
                      )}
                      <Ionicons
                        name="chevron-forward"
                        size={16}
                        color={theme.textLight}
                      />
                    </View>
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  sections: { gap: 18 },
  heading: { fontSize: 15, fontWeight: "600", marginLeft: 3, marginBottom: 7 },
  group: { borderWidth: 1, borderRadius: 16 },
  row: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 12,
    gap: 12,
  },
  symbol: {
    width: 38,
    height: 38,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  glyph: { fontSize: 21, fontWeight: "600", includeFontPadding: false },
  content: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    minHeight: 62,
    paddingVertical: 10,
  },
  separator: { borderTopWidth: StyleSheet.hairlineWidth },
  copy: { flex: 1, gap: 3 },
  title: { fontSize: 16, fontWeight: "600" },
  subtitle: { fontSize: 13 },
  badge: {
    fontSize: 12,
    fontWeight: "600",
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 12,
  },
});
